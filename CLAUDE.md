# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` (alias `npm start`): local dev server via `wrangler dev`, default `http://localhost:8787`
- `npm run deploy`: `wrangler deploy`
- `npm test`: runs Vitest in watch mode; use `npx vitest run` for a single pass
- `npx vitest run --project worker` / `npx vitest run --project node`: run one of the two test projects (see Testing)
- `npx vitest run test/index.spec.ts -t "name"`: run one test by name
- `npm run test:coverage`: single pass with v8 coverage for `src/` and `scripts/` (reports in `coverage/`)
- `npm run lint`: oxlint (correctness rules are errors)
- `npm run format` / `npm run format:check`: oxfmt (tabs, double quotes, printWidth 120)
- `npx tsc --noEmit`: typecheck (no npm script for it)
- `npm run cf-typegen`: regenerates `worker-configuration.d.ts`. Run after changing bindings in `wrangler.jsonc`.
- `npm run sync:emojis`: read-only. Lists the application's emojis via the Discord API (bot token and `DISCORD_APP_ID` from `.env`) and regenerates `src/Roblox/weapon-emojis.generated.ts`, which maps each emoji name to its `<:name:id>` markup. Upload emojis in the Developer Portal first, then run this and commit the result. Do not edit the generated file by hand.
- `npm run register`: registers the slash commands with Discord via `tsx --env-file=.env scripts/register-commands.ts`. Required after adding, removing, or changing command definitions; the Worker does not do this at runtime. Uses `DISCORD_GUILD_ID` for guild scope when set, otherwise global scope. On success it prints each registered command with its ID and options.

## Secrets and env files

Never print, copy, or commit any secret or `.env` value.

- **`.env` (local only)**: holds `DISCORD_APP_TOKEN`, `DISCORD_APP_PUBLIC_KEY`, `DISCORD_APP_ID`, `DISCORD_GUILD_ID`, and `ROBLOX_BOSS_RESULTS_TOKEN`. Used by `npm run register` and `npm run sync:emojis` (both `tsx --env-file=.env`) and read by `wrangler dev` for local development. Wrangler does not upload `.env` on deploy.
- **`.dev.vars`**: do not create one in this repo. When it exists, `wrangler dev` skips `.env` entirely, so local secrets go in `.env` alongside the Discord values.
- **Production secrets**: set with `npx wrangler secret put <NAME>` (one per name, prompts for the value). Secrets persist across `npm run deploy`. Required names: `DISCORD_APP_TOKEN`, `ROBLOX_BOSS_RESULTS_TOKEN`. `DISCORD_GUILD_ID` is not needed in production. `DISCORD_APP_PUBLIC_KEY` and `DISCORD_APP_ID` are not secrets (both are public in the Dev Portal), so they live in the `vars` block of `wrangler.jsonc`, read by `src/Discord/index.ts` at runtime. Never set them as secrets too: Wrangler rejects a deploy where a secret and a var share a name. Also never put them in `.env.production`.
- **Templates**: `.env.example` lists every variable name with empty values and is committed. Copy it to `.env` for local dev and to `.env.production` for production; both real files are git-ignored. Fill in values only in the real files, never in the example.
- **Bulk production secrets (optional)**: `npx wrangler deploy --secrets-file .env.production` uploads the file's values as Worker secrets, but only when passed explicitly. Never point it at the dev `.env`. Secrets missing from the file are kept from the previous version. `DISCORD_GUILD_ID` is only used by `npm run register`, so it does not need to be in `.env.production`.
- **Non-secret config**: goes in the `vars` block of `wrangler.jsonc`, never in `.env` for production.
- **Git**: `.env*` and `.dev.vars*` are git-ignored; keep it that way.
- **Source of truth**: Cloudflare docs at https://developers.cloudflare.com/workers/configuration/secrets/ and https://developers.cloudflare.com/workers/local-development/environment-variables/. Check them before changing this section.

## Architecture

This is a Cloudflare Worker (entry `src/index.ts`) with a Hono router that hosts a Discord bot built on the `discord-hono` library.

- **Routing (`src/index.ts`)**: one Hono app that only wires routes and middleware. Each handler lives in its own module: `GET /` is `getHealth` (`src/health.ts`), `POST /discord/interactions` is `postDiscordInteractions` (`src/Discord/interactions.ts`), and `POST /roblox/boss-results` is guarded by `requireRobloxBearerToken` and then handled by `postBossResults` (`src/Roblox/handlers/boss-results.ts`). Put new handlers in their own files and import them into `index.ts`, not inline.
- **Roblox layer (`src/Roblox/`)**: every Roblox route handler lives in `src/Roblox/handlers/` (currently `boss-results.ts` and `weapon-emojis.ts`). The rest of the folder holds shared code: `auth.ts` exports `requireRobloxBearerToken`, which requires `Authorization: Bearer <ROBLOX_BOSS_RESULTS_TOKEN>`. It fails closed: if the secret is missing, it returns 500 instead of letting requests through. Missing header returns 401 `Unauthorized`, malformed header returns 400 `Bad Request`, and a wrong token returns 401. `zod.ts` exports the `PlayerDataSchema` and `BossResultsSchema` zod schemas (readonly) and their inferred types for the boss-results payload. `boss-results.ts` returns 400 for a body that is not valid JSON, validates the body with `BossResultsSchema` (400 with per-field `issues` on failure), then posts an embed as the bot to the `DISCORD_BOSS_CHANNEL_ID` channel and returns 200 `{ status: "ok" }`. A missing bot token or channel ID returns 500, and a Discord rejection or network error returns 502. `discord.ts` builds the embed and posts it through `createRest(botToken)`, with `allowed_mentions` set to no parse types so player names cannot ping anyone.
- **Weapon emoji map (`GET /roblox/weapon-emojis`)**: guarded by `requireRobloxBearerToken`, it lists the application's emojis with the bot token (`DISCORD_APP_TOKEN`, `DISCORD_APP_ID`) and returns `{ "<name>": "<:name:id>" }`. Its handler is `src/Roblox/handlers/weapon-emojis.ts`; the Discord listing and markup helpers live in `src/Roblox/emoji.ts`, which `scripts/sync-weapon-emojis.ts` also uses. The Roblox Studio plugin `roblox/WeaponEmojiSync.lua` calls it with the Roblox token, so the bot token never leaves the Worker.
- **Boss results channel (`DISCORD_BOSS_CHANNEL_ID`)**: a non-secret var in the `vars` block of `wrangler.jsonc`, so it must appear in `worker-configuration.d.ts` (run `cf-typegen`). Boss results are posted as the bot, using `DISCORD_APP_TOKEN`, because webhook messages do not render application emoji and bot messages do. Do not add a webhook path back without checking that.
- **Discord objects (use `discord-hono`)**: build every Discord object (embeds, embed fields, components, command options, and so on) with the helpers exported from `discord-hono`, such as `makeEmbed`, `makeEmbedField`, and `makeSlashCommand`, not with hand-written object literals. Chain the builder and finish with `.toJSON()`. Send bot messages with the library's `createRest(token)` helper (e.g. `POST /channels/{channel.id}/messages`), not a hand-written `fetch`. The library's typings in `node_modules/discord-hono/dist/index.d.mts` are the reference for available helpers and their methods.
- **Roblox secret (`ROBLOX_BOSS_RESULTS_TOKEN`)**: declared as a binding in the generated `Env` type, so it must appear in `worker-configuration.d.ts`. Set it as a Worker secret for deployed use (`wrangler secret put`) and in `.env` for `wrangler dev`. Do not commit the value.
- **Discord layer (`src/Discord/`)**: the `/discord/interactions` route hands the raw request to `Discord.fetch`, which verifies the Discord signature and dispatches to a command. `src/Discord/index.ts` builds that handler with `factory.discord({ discordEnv })` (maps the `DISCORD_APP_*` env vars to the library's `PUBLIC_KEY`, `TOKEN`, `APPLICATION_ID`) and `.loader(Object.values(Commands))`.
- **Shared factory (`src/Discord/init.ts`)**: a single `createFactory<{ Bindings: Env }>()` instance. Every command must be created with `factory.command(...)` from this module, and both the runtime handler and the registration script use it.
- **Commands (`src/Discord/Commands/`)**: one file per command, each built from `makeSlashCommand`/`makeStringOption` and a handler that returns `c.res(...)`. Current commands are `Ping` and `Echo`, in files `ping.ts` and `echo.ts` (lowercase; keep import paths matching the actual filenames). To add a command, create the file, add it to the `Commands` object in `Commands/index.ts`, add tests under `test/discord/commands/`, and run `npm run register`. That map feeds both the loader and the registration script, so a command missing there is neither served nor registered.
- **Registration (`scripts/register-commands.ts`)**: runs outside the Worker in Node via `tsx`. It imports the same factory and command map from `src/` (via `factory.getCommands`), so it stays in sync with the runtime definitions.
- **Env typing**: `Env` is a global type from the generated `worker-configuration.d.ts`, not from a local declaration. Changing bindings means running `cf-typegen`.
- **Cloudflare specifics**: `AGENTS.md` requires fetching current Workers/Cloudflare docs before working on Workers APIs, bindings, or limits instead of relying on memory.

## Testing

Always run tests with coverage: use `npm run test:coverage` (or `npx vitest run --coverage`), not a plain `npx vitest run`. Coverage is part of every test run, so check the report for uncovered code in the files you changed and add tests for it.

Two Vitest projects are defined in `vitest.config.mts`:

- **`worker`**: `test/**/*.spec.ts` excluding `test/node/**`. Runs inside workerd through `@cloudflare/vitest-plugin`, which reads `wrangler.jsonc`. Use `cloudflare:test` (`env`, `createExecutionContext`, `waitOnExecutionContext`) for Worker code.
- **`node`**: `test/node/**/*.spec.ts`. Plain Node environment, for code under `scripts/` (`register-commands.spec.ts`, `sync-weapon-emojis.spec.ts`).

Shared helpers:

- `test/helpers/discord.ts`: generates a real Ed25519 keypair (`createSigningKey`) and builds Discord-signed requests (`signedInteractionRequest`, which accepts a `timestamp` and a `signedBody` to simulate tampering), unsigned requests (`unsignedInteractionRequest`), and slash-command payloads (`slashCommandInteraction`).
- `test/helpers/worker.ts`: `createDiscordHarness()` returns a `send` function that dispatches through the Worker's default export with an env whose `DISCORD_APP_PUBLIC_KEY` matches the harness key. Call it from `beforeAll`.

- `test/roblox/boss-results.spec.ts`: bearer-token authorization, payload validation, and bot delivery to the channel for `POST /roblox/boss-results`. It injects a known token and channel ID through the test env and mocks `fetch`, so Discord is never called.
- `test/roblox/weapon-emojis.spec.ts`: bearer-token authorization, the emoji map, and Discord failures for `GET /roblox/weapon-emojis`, plus the `buildWeaponEmojiMap` helper.
- `test/roblox/zod.spec.ts`: the boss-results zod schemas.
- `test/roblox/ranks.spec.ts`: the `EnumBossRank` wire values and the rank thumbnail map.

Coverage today: `GET /`, the Discord interactions route (`test/discord/interactions.spec.ts`), the Ping and Echo commands, the registration script, the emoji sync script, the Roblox zod schemas, the rank map, and both Roblox routes. Bearer-token auth has no separate spec; it is tested inside `test/roblox/boss-results.spec.ts` and `test/roblox/weapon-emojis.spec.ts`. Coverage excludes generated files (`src/**/*.generated.ts`) and the direct-run guards in the scripts, which are marked with `v8 ignore`.

## Roblox Studio plugin (`roblox/`)

- `roblox/WeaponEmojiSync.lua` is a Studio plugin, not part of the Worker build. It adds a "Zathria" toolbar with two buttons: **Set Roblox Token** and **Sync Weapon Emojis**. Sync calls `GET /roblox/weapon-emojis` and writes the map into a `WeaponEmojis` ModuleScript in `ServerStorage`.
- The Roblox bearer token is saved with `plugin:SetSetting`, so it stays on the machine running Studio. Never write it into the file, the repo, or the place. The file in the repo must keep its token placeholder.
- The plugin needs **Allow HTTP Requests** enabled in Game Settings → Security. It sends only the `Authorization` header, since Roblox rejects a custom `User-Agent`.
- The Luau is not typechecked, linted, formatted, or tested by this repo's tooling. Verify changes by running the plugin in Studio.
- The Worker URL in the plugin is hardcoded to production. Changing it to the dev server is not supported because Studio requests to localhost are unverified.

## Lint and format notes

- `.oxlintrc.json` and `.oxfmtrc.json` hold the lint and format config.
- oxlint's `no-restricted-imports` rule forbids `discord-api-types/*` subpaths except `discord-api-types/v10`. Its error message says to import from `'./discord'`, which does not exist in this repo, so import from `discord-api-types/v10` directly.
- `worker-configuration.d.ts` and `src/Roblox/weapon-emojis.generated.ts` are excluded from oxfmt. The generated emoji map is written by `npm run sync:emojis`, so do not format or hand-edit it.

## Git

- When asked to commit all changes, always commit in logical chunks (group related changes into separate commits) rather than a single commit containing everything.
