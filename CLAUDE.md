# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Zathria is a single Cloudflare Worker, scaffolded with the Cloudflare CLI (`cf`), that serves two things:

- An HTTP-interactions **Discord App**.
- An **API for a Roblox experience**, called by the Roblox game servers.

The two halves meet in the database: server managers pick a channel with the Discord `/configure` command, and `POST /roblox/boss-results` posts each boss result to every configured channel.

The Worker also calls Roblox itself: the Discord `/defender` command reads a player's saved data from the game's data store (see [Player data](#player-data-srcdiscordfeaturesdefender)).

The project is a work in progress, so expect gaps. For example, the game mode Elysium has no image yet.

The code on `master` is a rewrite that shares no Git history with the earlier attempts. Those are kept only as the tags `archive/legacy-worker-v1`, `archive/legacy-worker-v1-development` and `archive/legacy-worker-v2`. Their layout, names and scripts differ, so do not assume anything from them applies here.

## Commands

The toolchain is Vite+ (`vp`, which wraps Vite, Vitest, Oxlint and Oxfmt) plus the `cf` CLI.

| Task                    | Command                                                         |
| ----------------------- | --------------------------------------------------------------- |
| Dev server              | `npm run dev`                                                   |
| Build                   | `npm run build`                                                 |
| Deploy to staging       | `npm run deploy -- --mode=staging --secrets-file=.env.staging`  |
| Deploy to production    | `npm run deploy -- --secrets-file=.env.production`              |
| Format, lint, typecheck | `npm run check` (add fixes with `npx vp check --fix`)           |
| Typecheck only          | `npm run typecheck`                                             |
| Lint only               | `npx vp lint`                                                   |
| Format                  | `npm run format`                                                |
| All tests               | `npm test` (runs once; `npx vp test watch` to watch)            |
| One test file           | `npx vp test test/<path>.test.ts`                               |
| Tests by name           | `npx vp test -t "<regex>"`                                      |
| Test coverage           | `npx vp test --coverage` (HTML report in `.vitest/coverage/`)   |
| Register slash commands | `npm run register-commands:<mode>` (`development` or `staging`) |
| Register in production  | `npm run register-commands:production -- --guild=<server id>`   |
| Lint SQL migrations     | `npm run lint:sql` (needs `uv` installed)                       |
| Create a migration      | `npx cf d1 migrations create <message>`                         |
| Migrate the local D1    | `npx cf d1 migrations apply <database id> --local`              |

- `vp <name>` runs a built-in command; `vp run <name>` runs a `package.json` script.
- To find a `cf` command, use `npx cf cli search "<task>"` rather than walking nested `--help`. For Cloudflare docs, use `npx cf docs search "<question>"`. Keep queries anonymous (no IDs, names or domains).
- `vite` is overridden to Vite+'s core package. Import `defineConfig` from `vite-plus` and test APIs from `vite-plus/test`.
- `cf`, Vite+, Hono v5 and discord-hono are recent and change quickly. Check the installed package (Vite+ docs are in `node_modules/vite-plus/docs/`) instead of relying on memory.

## Architecture

### Routing

`src/index.ts` is the Worker entrypoint: one root Hono app that mounts both halves.

- **Roblox** routers are mounted under `/roblox` with `app.route()`. They are part of the OpenAPI document at `/openapi.json`, with Swagger UI at `/docs`. Every path under `/roblox` requires an API key (see [Authentication](#authentication-srcrobloxauthenticationts)).
- **Discord** routes (`POST /discord/interactions`, `GET /discord/health`) forward the raw request to a separate discord-hono app through `Discord.fetch(c.req.raw, c.env, c.executionCtx)`. discord-hono verifies the signature and dispatches the interaction. These are plain Hono routes, so they are not in the OpenAPI document.
- `GET /` returns a plain text message that shows the Worker is running.
- The Worker serves no static files. Images are on a separate CDN (see [Images](#images-cloudflare-r2)).

### OpenAPI routes (`src/lib/createRouter.ts`, `src/roblox/`)

- Create every router with `createRouter()`, not `new OpenAPIHono()`. It types `Bindings` and installs the hook that turns validation failures into a `422` with the `ValidationErrorSchema` shape. Declare that `422` response on each route that validates input.
- Routes go in `src/roblox/routes/` (`createRoute` plus `router.openapi(route, handler)`), schemas in `src/roblox/schemas/`. A route that needs helpers is a folder, such as `boss-results/`: `index.ts` exports the router, `Builders.ts` builds the Discord messages it sends, and `GameData.ts` maps ranks, game modes, bosses and branding to image URLs, and ranks to embed colors.
- Declare every status a route returns in its `responses`, including `500` and the `401` and `400` of the API key check. A route with a JSON body also returns `400` for malformed JSON and `415` for another `Content-Type`. Hono sends both as plain text, without calling the validation hook. For unexpected errors, log the error with `console.error` and return a fixed message, because D1's messages can expose table and column names.
- To send Discord messages from a Roblox route, use `createRest(c.env.DISCORD_BOT_TOKEN)` from discord-hono. Send to several channels with `Promise.allSettled`, so one failure does not stop the rest. Then check for both rejected promises and responses that are not `ok`, because `rest()` does not throw when Discord returns an error status.
- Import `z` from `@hono/zod-openapi`, not `zod`, so `.openapi("Name")` is available.
- Keep `required: true` on request bodies.
- Roblox payload fields are PascalCase (`BossName`, `TeamComposition`).
- `Rank`, `GameMode` and `BossName` are enums (`RankSchema`, `GameModeSchema`, `BossNameSchema`) whose values must match the names the game sends exactly. Add a new rank, game mode or boss there and in `GameData.ts` before the game sends it, or its results are rejected with a `422`.
- A new rank also needs a color in `RANK_COLORS`. Use `0xfffffe` for white, because Discord shows `0xffffff` as an embed without a color.
- The game sends percentages as decimals (`0.33` for 33%), such as a player's `Contribution`. Multiply them by 100 to display them.
- A team in the game has at most 8 players, so `TeamComposition` never has more. The schema does not enforce this. A full team fits well within Discord's description limit.
- Discord rejects the whole message when an embed breaks one of its limits (4096 characters in the description, 1024 in a field value, 6000 in total). Do not send an empty field value either: `buildBossResultsEmbed()` shows "None" for empty bonuses or penalties.

### Authentication (`src/roblox/Authentication.ts`)

The game sends `Authorization: Bearer <ROBLOX_API_KEY>` with every request. `authenticateRoblox`, built on Hono's `bearerAuth`, checks it.

- `src/index.ts` applies it to `/roblox/*`, so new Roblox routes are protected without extra code. Keep that `app.use()` above every `app.route("/roblox", ...)`, because Hono runs handlers in the order they are registered.
- `security: [{ RobloxApiKey: [] }]` in `createRoute` only documents the key and protects nothing. Add it to every Roblox route. The name must match the security scheme registered in `src/index.ts`.
- The key is checked before the request is validated. A missing or wrong key returns `401`, and a header that is not `Bearer <key>` returns `400`, both as plain text.
- Import `timingSafeEqual` from `hono/utils/buffer`. The one in `node:crypto` does not accept strings, and throws when the lengths differ.

### Images (Cloudflare R2)

Development, staging and production all use the same images. They are in the R2 bucket `zathria-assets`, served at `https://zathria-cdn.danonienko.dev` (`BASE_URL` in `GameData.ts`). The Worker only builds URLs, so it has no R2 binding.

- Object keys are `<folder>/<file>.png`, where the folder is `bosses`, `branding`, `modes` or `ranks` (`modes/default.png`).
- The images are not in this repository. The user keeps the originals elsewhere.
- Upload an image before adding it to `GameData.ts`: `npx cf r2 objects put modes/<file>.png --bucket-name zathria-assets --file <path> --content-type image/png`. This changes the live bucket, so run it only when the user asks.
- Do not overwrite an image, because Cloudflare and Discord may keep showing the cached one. Upload it under a new name and update `GameData.ts`.
- Do not request the URL of an image before it is uploaded, because Cloudflare caches the `404` for a few minutes.
- A game mode without an image is `undefined` in `GAME_MODES`, and the embed leaves the image out. Every rank and boss must have one.

### Discord App (`src/discord/`)

- `init.ts` creates the shared discord-hono `factory`. Build all commands, components and modals from it so they are typed against `Env`.
- `features/` groups code by feature, not by handler type. A feature is a single file (`Ping.ts`), or a folder (`Configure/`) that keeps its command, components, modals and database queries together. A folder's `index.ts` exports an array of its handlers.
- Name new files and folders in camelCase (`defender/datastore.ts`). The user plans to rename the PascalCase ones.
- `features/index.ts` collects the handlers of every feature in one array. A handler must be in that array to work: the Worker's `.loader(...)` loads all of it, and `scripts/registerCommands.ts` registers the commands in it (`factory.getCommands()` skips the rest).
- Adding a command or changing its definition (name, description, options) also requires re-registering it with Discord. Handler-only changes do not.
- Command and option names must be lowercase (`roblox_id`). discord-hono does not check this, so only the registration fails.
- discord-hono's response methods are easy to mix up:
  - `c.res()` sends a new message. `c.update().res()` edits the message that the component is on.
  - Inside `resDefer()`, `c.res()` does nothing. Use `c.followup()`, which **edits** the original response: the deferred reply, or the component's message after `c.update().resDefer()`. To send another message there, call `c.rest("POST", $webhooks$_$_, ...)`.
  - `c.followup()` and `c.rest()` do not throw when Discord returns an error status.
  - Call `c.flags("EPHEMERAL")` before `c.resDefer()`. The deferred response decides whether the reply is private, so a flag set later in the handler, after an `await`, has no effect on that.

### Player data (`src/discord/features/defender/`)

`/defender` reads a player's data from the game's Roblox data store through Roblox's Open Cloud API. `datastore.ts` sends the request and knows nothing about Discord. `schema.ts` validates the response. The command is unfinished: it replies with a fixed message instead of the data.

- The entry key is `<Roblox user ID>-MAIN`, in capitals, in the default scope.
- `ROBLOX_UNIVERSE_ID` and `ROBLOX_DATASTORE_NAME` are the same in every mode, so development and staging read the **live** player data. Only read from it, and give the Open Cloud key only the `universe-datastores.objects:read` permission.
- `getDefenderData()` returns `null` when the entry does not exist or is deleted, and throws on any other failure.
- The game saves some fields, such as `Career`, as JSON text inside a string. Wrap their schema in `jsonString()`.
- Roblox saves an empty table as `[]`, even when it would otherwise be an object. Use `table()` for objects with any keys, which turns `[]` into `{}`.
- The schema was written from the data of one experienced player. Keep fields optional unless the command cannot work without them, because one invalid field rejects the whole entry. Fields that are not in the schema are removed.
- The full data is far longer than a Discord message can be, and describes a real player. Do not log it or commit it.

### Database (`migrations/`, `src/lib/database.ts`)

- Queries used by one Discord feature go in that feature's folder (`Configure/Database.ts`). Queries used outside the Discord features go in `src/lib/database.ts`.
- `guild_config` has one row per Discord server. Its setting columns are nullable, and `NULL` means the setting has not been configured.
- The Worker's D1 database is bound as `DATABASE`. There are two deployed databases: `zathria-staging` for the `staging` mode, and `zathria` for production. `cf dev` and tests use local databases instead. Every mode except `staging` has the `zathria` ID, so use that ID to migrate the database of `cf dev`.
- Change the schema only by adding a migration to `migrations/`. Never edit one that has been applied to a deployed database.
- `cf d1 migrations apply` changes a **deployed** database unless `--local` is given, so run it without `--local` only when the user asks. It takes the database ID from `cloudflare.config.ts`, not its name. CI applies new migrations to the deployed databases (see [Continuous integration and deployment](#continuous-integration-and-deployment)). They run just before the new code is deployed, so the old code must keep working on the new schema: to remove or rename a column, first deploy code that no longer uses it.
- End every statement in a migration with a semicolon, including the last one, because `cf` appends its own `INSERT`. `.sqlfluff` enforces this.
- D1 throws when a query fails, and `success` is always `true`. Handle errors with `try`/`catch`.

### Configuration

- `cloudflare.config.ts` replaces `wrangler.toml` and declares all bindings under `worker.env`. The global `Env` type is generated from it into `.cloudflare/types/` (gitignored) by `cf workers types`, which `check` and `typecheck` run first. Rerun one of them after changing bindings.
- The config mode (`--mode`) picks the Worker name, domain, database and Discord App. Builds and deploys default to `production`.

  | Mode          | Worker            | Domain                           | Database          | Discord App   | Secrets           |
  | ------------- | ----------------- | -------------------------------- | ----------------- | ------------- | ----------------- |
  | `development` | local (`cf dev`)  | local                            | local             | `development` | `.env.local`      |
  | `staging`     | `zathria-staging` | `zathria-staging.danonienko.dev` | `zathria-staging` | `staging`     | `.env.staging`    |
  | `production`  | `zathria`         | `zathria.danonienko.dev`         | `zathria`         | `production`  | `.env.production` |

- Deployed Workers are reachable only at their custom domain (`domains`). `workersDev` and `previewUrls` are off, so `workers.dev` URLs do not work. The Interactions Endpoint URL of each deployed Discord App, and the URL the game calls, must use the custom domain.
- Only `staging` has its own Worker name, domain and database. **Deploying with any other mode replaces the production Worker**, so check the Worker name in the output of `cf deploy`.
- `discord.config.ts` holds the non-secret IDs and public keys of the three Discord Apps. Tests bind the **development** app, as does any mode without an app of its own. Interactions sent by another app fail signature verification.
- There are three secrets: `DISCORD_BOT_TOKEN`, `ROBLOX_API_KEY` and `ROBLOX_OPEN_CLOUD_KEY`. Deploys upload them only when `--secrets-file` is given. Use the file of the same mode: the token must belong to the Discord App that the mode binds, and each mode has its own API key. The `.env` files are gitignored; `.env.example` lists the variables they need.
- `ROBLOX_API_KEY` must be the same key that the game sends to that Worker, or every Roblox request is rejected with a `401`. If the secret is not set at all, they fail with a `500`.
- `ROBLOX_OPEN_CLOUD_KEY` goes the other way: the Worker sends it to Roblox to read the data store. It is created in Roblox's Creator Dashboard. Do not mix up the two.
- When adding a secret, declare it in `cloudflare.config.ts`, and add it to `.env.example`, to every `.env` file and, with a fake value, to `ci.yml`.
- To reach the dev server through a hostname other than `localhost`, add it to `server.allowedHosts` in `vite.config.ts`, or Vite blocks the request. `zathria-development.danonienko.dev` is already there.
- Tests load `.env.local`, so `env.DISCORD_BOT_TOKEN` and `env.ROBLOX_OPEN_CLOUD_KEY` are the real development ones there. Do not let tests call the Discord or Roblox APIs, or print these values when they fail. `setupMocks()` blocks `fetch` (see [Tests](#tests)).
- `registerCommands.ts` requires both `--mode` (which Discord App) and `--guild` (which server). It does not support global registration, and refuses an empty `--guild` because discord-hono would then register globally. The npm scripts for development and staging hardcode both, with the same server. The production script hardcodes only `--mode`, so that the server is chosen on each run: pass it with `-- --guild=<server id>`. On any failure the script prints the error message and exits with `1`.

### Imports

`#discord/*`, `#roblox/*` and `#lib/*` map to `src/` through `imports` in `package.json`. Keep explicit `.ts` extensions: `scripts/` runs directly in Node with type stripping, and it imports from `src/discord/`. Code reachable from there must avoid syntax Node cannot strip (such as `enum`) and must not import `cloudflare:*` modules.

## Tests

`vitest.config.ts` defines two projects, each with its own directory (run one with `npx vp test --project <name>`). Test files placed directly in `test/` are not picked up.

- `node`: `test/node/`, for the code in `scripts/`. Runs in plain Node.
- `worker`: `test/worker/`, for the code in `src/`. Runs in the Workers runtime via `@cloudflare/vitest-plugin`, using `cloudflare.config.ts`. Call the Worker with `exports.default.fetch(new Request(...))` from `cloudflare:workers`. To replace a binding, call `app.fetch(request, { ...env, NAME: value }, createExecutionContext())` instead.

Shared helpers for worker tests are in `test/worker/helpers.ts`. Call `setupMocks()` at the top of every file whose code can send requests: it blocks `fetch` and captures `console.error`. Assert on the `fetchMock` and `consoleError` it exports. `breakDatabase()` makes every query throw.

- **Discord** tests are in `test/worker/discord/`, with one file per feature in `features/`. Call `setupDiscordTests()` from its `helpers.ts` at the top of each file (it includes `setupMocks()`), and run commands with `runCommand(Name.command, options)`. For components, or commands that need fields such as `guild_id`, pass the whole interaction to `interact()` (see `Configure.test.ts`). When a command calls both Roblox and Discord, make `fetchMock` answer by URL (see `mockRoblox()` in `defender.test.ts`). Use discord-hono's own helpers where they fit instead of writing new ones; some, such as `testCommandRequestBodyJson`, are missing from its docs, so check `node_modules/discord-hono/dist/index.d.mts`.
- **Roblox** tests are in `test/worker/roblox/`, with one file per route. Bind a fake `ROBLOX_API_KEY` and send it in the `Authorization` header, or every request returns `401`. If the route sends Discord messages, bind a fake `DISCORD_BOT_TOKEN` too. See `post()` in `boss-results.test.ts`.
- `test/worker/openapi.test.ts` lists every path in the OpenAPI document, so update it when adding a Roblox route.

Worker tests use a local D1 database. The setup file `test/worker/applyMigrations.ts` applies everything in `migrations/` to it, so new migrations need no test changes. Each test file gets its own database, but tests in the same file share it, so delete the rows they create between tests. Keep `remoteBindings: false` in `vitest.config.ts`: it stops tests from reaching a deployed database.

Inline projects inherit the root config, so keep the Cloudflare plugin inside the `worker` project.

If a package fails to load in a worker test (for example "Module not found" from a CommonJS package), add the exact import path to `deps.optimizer.ssr.include` in the `worker` project. Do not work around it in the tests.

On Windows, run tests from a path with an uppercase drive letter (`C:\`). From `c:\`, the `node` project fails with "Vitest failed to find the runner", while the `worker` project still passes.

Coverage uses Istanbul because Cloudflare's docs list V8 coverage as unsupported, although it works with `@cloudflare/vitest-plugin` 1.13.0. Keep `@vitest/coverage-istanbul` at exactly the same version as `vitest`. Code that runs in a child process is not counted, so the last line of `registerCommands.ts` has an `istanbul ignore` hint. Use such a hint only for code that a test runs in a way coverage cannot see, and keep the `-- @preserve` part, because comments without it can be stripped before coverage reads them.

When an AI agent runs coverage, Vitest hides fully covered files from the terminal table (it turns on `skipFull`). A file in `src/` or `scripts/` that is missing from the table is therefore at 100%, not excluded. To see its numbers, add `--coverage.reporter=json-summary` and read `.vitest/coverage/coverage-summary.json`.

## Continuous integration and deployment

Changes move from a feature branch to `development`, then `staging`, then `master`, through pull requests. Merge `development` into `staging` and `staging` into `master` with a merge commit, not a squash, so the branches keep a shared history.

The first release is tagged `v1.0.0`, on the commit that merged `staging` into `master`. The user creates tags and GitHub releases by hand, after the production deploy succeeds, so that the tags are signed (and annotated) with their own key. Do not automate this in CI, which cannot sign with that key. Pushing a tag does not deploy anything.

`.github/workflows/ci.yml` has two jobs:

- `verify` runs on every pull request, and on pushes to `staging` and `master`. It runs `npm run check`, `npm test` and `npm run deploy -- --dry-run` for both `staging` and `production`, which builds the Worker without uploading it. It uses fake values for all secrets and has no Cloudflare login, so none of these may need real ones.
- `deploy` runs after `verify` passes, only on pushes. `staging` deploys to staging and `master` to production. It applies the D1 migrations, then deploys the Worker. Its database IDs are copied from `cloudflare.config.ts`, so change them in both.

`deploy` uses the GitHub secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. It does not have the Worker's own secrets: they stay on Cloudflare between deploys. A deploy fails if a secret declared in `cloudflare.config.ts` is not set on the Worker, so before merging a new secret, deploy it by hand once with `--secrets-file`. It also fails if the Worker's configuration was changed in the Cloudflare dashboard, so change it in `cloudflare.config.ts` instead. CI does not register slash commands.

`.github/workflows/branch-policy.yml` fails pull requests into `master` that do not come from `staging`. It runs from the copy on `master`, so changes to it take effect only once they are there.

GitHub blocks `pull_request_target`, the event that triggers it, by default in public repositories. An Actions policy on GitHub (Settings > Actions > Policies) allows that event for this one file. Without the policy, the workflow ends in `startup_failure` and its required check never reports, so pull requests into `master` cannot be merged. The policy matches the file by path, so update it when renaming the file. Read it with `gh api "repos/{owner}/{repo}/actions/policies"`, and change it only when the user asks.

GitHub rulesets protect `staging` and `master`. They are set on GitHub, not in this repository, so read them with `gh api "repos/{owner}/{repo}/rulesets"`. Change them only when the user asks.

- `Protected` covers both branches. It requires a pull request merged with a merge commit, signed commits, and a passing `verify` check. Nobody can bypass it, so never push to these branches directly.
- `Release Path` covers `master`. It requires the `Only staging can merge into master` check.
- `Release Owner` covers `master`. It blocks every update, except pull requests merged by a repository admin.

The required checks are matched by job name. When renaming the `verify` job or the job in `branch-policy.yml`, update the ruleset too, or pull requests wait forever for a check that never runs.

## Working conventions

- Commit only when the user asks. Split commits into self-contained changes and stage files by path, not with `git add -A`.
- When `npm run check` reports formatting issues, run `npm run format` to fix them without asking. `check` stops at formatting issues, so run it again afterwards to get the lint and type results.
- Change code with the editor tools (Edit/Write), not shell `sed` or heredocs, so the user can review diffs in VS Code.
- Write paths in `.vscode/settings.json` with forward slashes, so they resolve on every system.
