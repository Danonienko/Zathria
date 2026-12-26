# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Zathria is a single Cloudflare Worker, scaffolded with the Cloudflare CLI (`cf`), that serves two things:

- An HTTP-interactions **Discord App**.
- An **API for a Roblox experience**, called by the Roblox game servers.

The two halves meet in the database: server managers pick a channel with the Discord `/configure` command, and `POST /roblox/boss-results` posts each boss result to every configured channel.

The project is a work in progress, so expect stubs and `TODO` comments. For example, boss results are still sent as a plain test message, and `buildBossResultsEmbed()` is empty.

`worker-v3` is a rewrite. Earlier attempts are on the `master`, `development` and `worker-v2` branches; their layout, names and scripts differ, so do not assume anything from them applies here.

## Commands

The toolchain is Vite+ (`vp`, which wraps Vite, Vitest, Oxlint and Oxfmt) plus the `cf` CLI.

| Task                    | Command                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| Dev server              | `npm run dev`                                                      |
| Build / deploy          | `npm run build` / `npm run deploy`                                 |
| Format, lint, typecheck | `npm run check` (add fixes with `npx vp check --fix`)              |
| Typecheck only          | `npm run typecheck`                                                |
| Lint only               | `npx vp lint`                                                      |
| Format                  | `npm run format`                                                   |
| All tests               | `npm test` (runs once; `npx vp test watch` to watch)               |
| One test file           | `npx vp test test/<path>.test.ts`                                  |
| Tests by name           | `npx vp test -t "<regex>"`                                         |
| Test coverage           | `npx vp test --coverage` (HTML report in `.vitest/coverage/`)      |
| Register slash commands | `npm run register-commands:dev` / `npm run register-commands:prod` |
| Lint SQL migrations     | `npm run lint:sql` (needs `uv` installed)                          |
| Create a migration      | `npx cf d1 migrations create <message>`                            |
| Migrate the local D1    | `npx cf d1 migrations apply <database id> --local`                 |

- `vp <name>` runs a built-in command; `vp run <name>` runs a `package.json` script.
- To find a `cf` command, use `npx cf cli search "<task>"` rather than walking nested `--help`. For Cloudflare docs, use `npx cf docs search "<question>"`. Keep queries anonymous (no IDs, names or domains).
- `vite` is overridden to Vite+'s core package. Import `defineConfig` from `vite-plus` and test APIs from `vite-plus/test`.
- `cf`, Vite+, Hono v5 and discord-hono are recent and change quickly. Check the installed package (Vite+ docs are in `node_modules/vite-plus/docs/`) instead of relying on memory.

## Architecture

### Routing

`src/index.ts` is the Worker entrypoint: one root Hono app that mounts both halves.

- **Roblox** routers are mounted under `/roblox` with `app.route()`. They are part of the OpenAPI document at `/openapi.json`, with Swagger UI at `/docs`.
- **Discord** routes (`POST /discord/interactions`, `GET /discord/health`) forward the raw request to a separate discord-hono app through `Discord.fetch(c.req.raw, c.env, c.executionCtx)`. discord-hono verifies the signature and dispatches the interaction. These are plain Hono routes, so they are not in the OpenAPI document.

### OpenAPI routes (`src/lib/createRouter.ts`, `src/roblox/`)

- Create every router with `createRouter()`, not `new OpenAPIHono()`. It types `Bindings` and installs the hook that turns validation failures into a `422` with the `ValidationErrorSchema` shape. Declare that `422` response on each route that validates input.
- Routes go in `src/roblox/routes/` (`createRoute` plus `router.openapi(route, handler)`), schemas in `src/roblox/schemas/`. A route that needs helpers is a folder, such as `boss-results/`: `index.ts` exports the router, and `Builders.ts` builds the Discord messages it sends.
- Declare every status a route returns in its `responses`, including `500`. A route with a JSON body also returns `400` for malformed JSON and `415` for another `Content-Type`. Hono sends both as plain text, without calling the validation hook. For unexpected errors, log the error with `console.error` and return a fixed message, because D1's messages can expose table and column names.
- To send Discord messages from a Roblox route, use `createRest(c.env.DISCORD_BOT_TOKEN)` from discord-hono. Send to several channels with `Promise.allSettled`, so one failure does not stop the rest. Then check for both rejected promises and responses that are not `ok`, because `rest()` does not throw when Discord returns an error status.
- Import `z` from `@hono/zod-openapi`, not `zod`, so `.openapi("Name")` is available.
- Keep `required: true` on request bodies.
- Roblox payload fields are PascalCase (`BossName`, `TeamComposition`).

### Discord App (`src/discord/`)

- `init.ts` creates the shared discord-hono `factory`. Build all commands, components and modals from it so they are typed against `Env`.
- `features/` groups code by feature, not by handler type. A feature is a single file (`Ping.ts`), or a folder (`Configure/`) that keeps its command, components, modals and database queries together. A folder's `index.ts` exports an array of its handlers.
- `features/index.ts` collects the handlers of every feature in one array. A handler must be in that array to work: the Worker's `.loader(...)` loads all of it, and `scripts/registerCommands.ts` registers the commands in it (`factory.getCommands()` skips the rest).
- Adding a command or changing its definition (name, description, options) also requires re-registering it with Discord. Handler-only changes do not.
- discord-hono's response methods are easy to mix up:
  - `c.res()` sends a new message. `c.update().res()` edits the message that the component is on.
  - Inside `resDefer()`, `c.res()` does nothing. Use `c.followup()`, which **edits** the original response: the deferred reply, or the component's message after `c.update().resDefer()`. To send another message there, call `c.rest("POST", $webhooks$_$_, ...)`.
  - `c.followup()` and `c.rest()` do not throw when Discord returns an error status.

### Database (`migrations/`, `src/lib/database.ts`)

- Queries used by one Discord feature go in that feature's folder (`Configure/Database.ts`). Queries used outside the Discord features go in `src/lib/database.ts`.
- `guild_config` has one row per Discord server. Its setting columns are nullable, and `NULL` means the setting has not been configured.
- The Worker's D1 database is bound as `DATABASE`. Every mode has the same database ID, so the development and production apps share one deployed database. `cf dev` and tests use local databases instead.
- Change the schema only by adding a migration to `migrations/`. Never edit one that has been applied to the deployed database.
- `cf d1 migrations apply` changes the **deployed** database unless `--local` is given, so run it without `--local` only when the user asks. It takes the database ID from `cloudflare.config.ts`, not its name.
- End every statement in a migration with a semicolon, including the last one, because `cf` appends its own `INSERT`. `.sqlfluff` enforces this.
- D1 throws when a query fails, and `success` is always `true`. Handle errors with `try`/`catch`.

### Configuration

- `cloudflare.config.ts` replaces `wrangler.toml` and declares all bindings under `worker.env`. The global `Env` type is generated from it into `.cloudflare/types/` (gitignored) by `cf workers types`, which `check` and `typecheck` run first. Rerun one of them after changing bindings.
- `discord.config.ts` holds the non-secret IDs and public keys of two Discord Apps, `development` and `production`.
  - `registerCommands.ts` picks the app with `--mode`.
  - `cloudflare.config.ts` picks the app the Worker binds from the config mode. Builds and deploys default to `production`. `cf dev` and tests bind the **development** app, as does any mode without an app of its own. Interactions sent by the other app fail signature verification.
- `DISCORD_BOT_TOKEN` is the only secret. It is in `.env.local` (development) and `.env.production` (production). `npm run deploy` does not upload it; to upload it with a deploy, run `npx cf deploy --secrets-file .env.production`.
- Tests load `.env.local`, so `env.DISCORD_BOT_TOKEN` is the real development token there. Do not let tests call the Discord API. `setupMocks()` blocks `fetch` (see [Tests](#tests)).
- `registerCommands.ts` registers to a guild whenever `--guild` is given, even with `--global`. Both npm scripts hardcode `--guild`, so global registration means running the script directly with `--global` and no `--guild`.

### Imports

`#discord/*`, `#roblox/*` and `#lib/*` map to `src/` through `imports` in `package.json`. Keep explicit `.ts` extensions: `scripts/` runs directly in Node with type stripping, and it imports from `src/discord/`. Code reachable from there must avoid syntax Node cannot strip (such as `enum`) and must not import `cloudflare:*` modules.

## Tests

`vitest.config.ts` defines two projects, each with its own directory (run one with `npx vp test --project <name>`). Test files placed directly in `test/` are not picked up.

- `node`: `test/node/`, for the code in `scripts/`. Runs in plain Node.
- `worker`: `test/worker/`, for the code in `src/`. Runs in the Workers runtime via `@cloudflare/vitest-plugin`, using `cloudflare.config.ts`. Call the Worker with `exports.default.fetch(new Request(...))` from `cloudflare:workers`. To replace a binding, call `app.fetch(request, { ...env, NAME: value }, createExecutionContext())` instead.

Shared helpers for worker tests are in `test/worker/helpers.ts`. Call `setupMocks()` at the top of every file whose code can send requests: it blocks `fetch` and captures `console.error`. Assert on the `fetchMock` and `consoleError` it exports. `breakDatabase()` makes every query throw.

- **Discord** tests are in `test/worker/discord/`, with one file per feature in `features/`. Call `setupDiscordTests()` from its `helpers.ts` at the top of each file (it includes `setupMocks()`), and run commands with `runCommand(Name.command, options)`. For components, or commands that need fields such as `guild_id`, pass the whole interaction to `interact()` (see `Configure.test.ts`). Use discord-hono's own helpers where they fit instead of writing new ones; some, such as `testCommandRequestBodyJson`, are missing from its docs, so check `node_modules/discord-hono/dist/index.d.mts`.
- **Roblox** tests are in `test/worker/roblox/`, with one file per route. If the route sends Discord messages, bind a fake `DISCORD_BOT_TOKEN` (see `boss-results.test.ts`).
- `test/worker/openapi.test.ts` lists every path in the OpenAPI document, so update it when adding a Roblox route.

Worker tests use a local D1 database. The setup file `test/worker/applyMigrations.ts` applies everything in `migrations/` to it, so new migrations need no test changes. Each test file gets its own database, but tests in the same file share it, so delete the rows they create between tests. Keep `remoteBindings: false` in `vitest.config.ts`: it stops tests from reaching the deployed database.

Inline projects inherit the root config, so keep the Cloudflare plugin inside the `worker` project.

If a package fails to load in a worker test (for example "Module not found" from a CommonJS package), add the exact import path to `deps.optimizer.ssr.include` in the `worker` project. Do not work around it in the tests.

On Windows, run tests from a path with an uppercase drive letter (`C:\`). From `c:\`, the `node` project fails with "Vitest failed to find the runner", while the `worker` project still passes.

Coverage uses Istanbul because Cloudflare's docs list V8 coverage as unsupported, although it works with `@cloudflare/vitest-plugin` 1.13.0. Keep `@vitest/coverage-istanbul` at exactly the same version as `vitest`. Code that runs in a child process is not counted.

When an AI agent runs coverage, Vitest hides fully covered files from the terminal table (it turns on `skipFull`). A file in `src/` or `scripts/` that is missing from the table is therefore at 100%, not excluded. To see its numbers, add `--coverage.reporter=json-summary` and read `.vitest/coverage/coverage-summary.json`.

## Working conventions

- Commit only when the user asks. Split commits into self-contained changes and stage files by path, not with `git add -A`.
- When `npm run check` reports formatting issues, run `npm run format` to fix them without asking. `check` stops at formatting issues, so run it again afterwards to get the lint and type results.
- Change code with the editor tools (Edit/Write), not shell `sed` or heredocs, so the user can review diffs in VS Code.
