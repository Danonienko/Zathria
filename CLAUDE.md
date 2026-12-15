# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Zathria is a single Cloudflare Worker (scaffolded with the `cf` CLI) that serves two things:

- An **HTTP-interactions Discord App** (slash commands; later modals and components).
- A **public API for a Roblox experience**: the Roblox game servers send requests to this worker.

The project is still early. Some code exists, but nothing is finished. Expect stubs (for example, `postBossResults` returns `501 Not Implemented`).

## Commands

The toolchain is **Vite+** (`vp`, which wraps Vite, Vitest, Oxlint and Oxfmt) driven by the **`cf`** CLI. `cf dev` and `cf build` call `vp dev` and `vp build` under the hood.

| Task                       | Command                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Local dev server           | `npm run dev` (`cf dev`)                                                                                                 |
| Build                      | `npm run build` (`cf build`)                                                                                             |
| Deploy                     | `npm run deploy` (`cf deploy`, which builds first)                                                                       |
| Register Discord commands  | `npm run register-commands` (development app, test server; `-- --global`; `-- --mode production` for the production app) |
| Format, lint and typecheck | `npm run check` (`cf workers types && vp check`)                                                                         |
| Typecheck only             | `npm run typecheck`                                                                                                      |
| Format                     | `npm run format` (`vp fmt`)                                                                                              |
| All tests                  | `npm test` (`vp test`; runs once, no watch)                                                                              |
| Tests with coverage        | `npm run test:coverage` (Istanbul; report in `coverage/`)                                                                |
| One test file              | `npx vp test tests/worker/discord/commands/ping.test.ts`                                                                 |
| Tests by name              | `npx vp test -t "<regex>"`                                                                                               |
| One Vitest project         | `npx vp test --project <name>`                                                                                           |
| Watch mode                 | `npx vp test watch`                                                                                                      |
| Run a TS script            | `npx vpx scripts/<file>.ts` (do not add `tsx`/`ts-node`)                                                                 |

- `vp <name>` runs a **built-in** command and `vp run <name>` runs a `package.json` script. They are not the same thing.
- **`Env` is generated.** `cf workers types` writes `.cloudflare/types/index.d.ts` and infers the global `Env` type from the bindings in `cloudflare.config.ts`. After adding or changing a binding (secret, text var, D1, KV and so on), rerun `npm run typecheck` so `Env` picks it up. `.cloudflare/` is gitignored; never hand-edit it.
- To find `cf` commands, run `npx cf cli search "<task>"`; to search the docs, run `npx cf docs search "<question>"`. Keep queries anonymous: no IDs, names or domains.
- Formatting comes from `vite.config.ts`: tabs, double quotes, semicolons, ES5 trailing commas, sorted imports, 120 columns. Lint is type-aware.

## Architecture

### Request flow

`src/index.ts` is a Hono app (`Hono<{ Bindings: Env }>`) exported as the worker's `fetch` handler. It only does routing:

- `POST /discord/interactions` → `src/discord/handlers/postDiscordInteractions.ts`. This forwards the raw request to the discord-hono app (`Discord.fetch(c.req.raw, c.env, c.executionCtx)`). discord-hono does Discord signature verification and interaction dispatch, so the Hono layer is only a thin adapter.
- `POST /roblox/boss-results` → `src/roblox/postBossResults.ts`.

### Discord App (`src/discord/app/`)

- `init.ts`: creates the shared discord-hono `factory` (`createFactory<{ Bindings: Env }>()`). Every command, modal and component must be built from this factory so it is typed against `Env`.
- `commands/<name>.ts`: one file per command, built as `factory.command(makeSlashCommand(...), handler)`.
- `commands/index.ts`: a barrel object of all commands. **Every new command must be added here**, or it is not loaded.
- `index.ts`: builds the `DiscordHono` app with `factory.discord({ discordEnv })` and maps worker bindings to discord-hono's `APPLICATION_ID` / `PUBLIC_KEY` / `TOKEN`. It then calls `.loader(Object.values(Commands))`.

Use `discord-hono` APIs for all Discord work wherever possible (builders, `register`, components, modals). Use `discord-api-types` for raw Discord types and enums, and **always import from `discord-api-types/v10`**: never the bare package, another API version, or a deeper subpath such as `discord-api-types/payloads/v10`. Lint enforces this with `no-restricted-imports` in `vite.config.ts`, and it covers `import type` too.

### Roblox (`src/roblox/`)

These are handlers for the Roblox-facing API. There is no `handlers/` subdirectory here on purpose, for now. Handlers are plain Hono handlers `(c: Context) => Response`.

### Configuration and bindings

- `cloudflare.config.ts` is the worker config (the `cf/config` `defineConfig`; it replaces `wrangler.toml`). It declares the entrypoint, the compatibility date, and every binding under `worker.env`.
- There are **two Discord Apps**: a development bot (local) and a production bot. `discord.config.ts` holds their non-secret constants (`DISCORD_APPS`: app ID and public key for each) and the test server ID.
  - `cloudflare.config.ts` is a function of the `cf` mode (`ctx.mode`) and binds the matching app with `discordAppFor(ctx.mode)` as the `DISCORD_APP_ID` / `DISCORD_APP_PUBLIC_KEY` text bindings. `cf dev` runs in `development` mode, `cf build` / `cf deploy` in `production`, Vitest in `test` (development app), and `cf workers types` with no mode (development app). Any other mode throws.
  - `npm run register-commands` takes the same choice through `--mode development|production` (default `development`), which picks both the app and its `.env` file.
- **Secrets live in `.env.local` (local development) and `.env.production` (production)**, not `.env` and not `.dev.vars`. `DISCORD_APP_TOKEN` is declared with `bindings.secret()`.
  - `.env.local`: the development bot's secrets. The Cloudflare Vite plugin reads it during `cf dev`, and `npm run register-commands` reads it in `development` mode.
  - `.env.production`: the production bot's secrets. `npm run deploy` uploads every key in it as a Worker secret (`cf deploy --secrets-file`), so it holds Worker secrets only, never `cf` credentials such as `CLOUDFLARE_API_TOKEN`. `npm run register-commands -- --mode production` reads it too.
- Package import aliases are defined in `package.json` `"imports"`: `#discord/*` → `src/discord/*` and `#roblox/*` → `src/roblox/*`. Imports keep explicit `.ts` extensions (`allowImportingTsExtensions`, `verbatimModuleSyntax`).

## Project layout rules

- **Node scripts** (for example, Discord command registration) go in `scripts/`. Write them to be unit-testable: export the logic as functions and keep the CLI entry and side effects separate.
- **Tests** go in `tests/` and are split into two Vitest projects, defined in `vitest.config.ts`:
  - `node` (`tests/node/`): tests for Node code and `scripts/`, run in the plain Node environment.
  - `worker` (`tests/worker/`): tests that run in the Workers runtime through `@cloudflare/vitest-plugin` (`cloudflareTest({ config: true })` loads `cloudflare.config.ts`). Call the worker with `exports.default.fetch(...)` from `cloudflare:workers`.
    - `tests/worker/discord/commands/`: **one test file per command**. Future modals and components follow the same pattern (`tests/worker/discord/modals/`, `tests/worker/discord/components/`), one file each.
    - `tests/worker/discord/helpers.ts`: `sendInteraction()` signs an interaction and sends it through the worker. `vitest.config.ts` generates a throwaway Ed25519 key pair on each run. Its public key replaces `DISCORD_APP_PUBLIC_KEY` and a dummy value replaces `DISCORD_APP_TOKEN`, so tests never use the real key or token. Build command bodies with discord-hono's `testCommandRequestBodyJson(Command.command)`.
    - `tests/worker/roblox/`: Roblox API tests.
- `discord-api-types` is CommonJS and fails to load in workerd unless it is pre-bundled. Only `discord-api-types/v10` is pre-bundled (`deps.optimizer.ssr.include` in the `worker` project).
- `tsconfig.json` covers `scripts/` and loads both the Workers and the Node (`@types/node`) types. The two define `URL` differently, so in scripts pass Node APIs string paths (for example `join(import.meta.dirname, ...)`), not `URL` objects.

## Working conventions

- Use the editor tools (Edit/Write) to change code, not shell `sed`/heredocs, so the user can see the diffs in VS Code.
- Commit only when the user asks. When you do, commit in logical chunks: one commit per self-contained change (for example, tooling/config, a feature with its tests, docs), not one large commit. Stage files explicitly by path rather than with `git add -A`.
- Do not guess about APIs. `cf`, Vite+, Hono v5, discord-hono and the `cf/config` format are all recent and change quickly. Read the docs below, or the `README.md` / `docs/` in `node_modules`, before making changes you are unsure of. `node_modules/vite-plus/docs/` holds local Vite+ docs.

## Documentation

- Cloudflare docs (general): https://developers.cloudflare.com/
- Cloudflare Workers: https://developers.cloudflare.com/workers/
- Cloudflare CLI (`cf`): https://developers.cloudflare.com/cf/
- Cloudflare D1: https://developers.cloudflare.com/d1/
- Workers Vitest integration: https://developers.cloudflare.com/workers/testing/vitest-integration/
- Discord Developer docs: https://discord.com/developers/docs/intro
- Discord-Hono: https://discord-hono.luis.fun
- Hono: https://hono.dev/docs/
- Vite+: https://viteplus.dev/guide/
