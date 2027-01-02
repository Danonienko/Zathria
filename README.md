# Zathria

[![CI](https://github.com/Nostalgic-Proctors/Zathria/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/Nostalgic-Proctors/Zathria/actions/workflows/ci.yml)

Zathria posts boss fight results from the Roblox experience **Defend the Statue** to Discord. It can also look up a player's saved game data.

It is a single [Cloudflare Worker](https://developers.cloudflare.com/workers/) with two halves:

- A **Discord App** that server managers use to choose where the results go, and that anyone can use to look up a player.
- An **HTTP API** that the Roblox game servers call when a boss fight ends.

```mermaid
flowchart LR
    manager[Server manager] -- "/configure" --> worker[Zathria]
    game[Roblox game server] -- "POST /roblox/boss-results" --> worker
    worker <--> db[(D1 database)]
    worker -- "Boss results" --> channels[Configured Discord channels]
    user[Discord user] -- "/defender" --> worker
    worker -- "Reads player data" --> store[(Roblox data store)]
```

The project is a work in progress.

## Discord commands

| Command      | What it does                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| `/configure` | Opens a panel to pick the boss results channel. Requires the **Manage Server** permission.                    |
| `/defender`  | Looks up a player's saved game data by Roblox user ID. In progress: it only says whether the player has data. |
| `/ping`      | Replies with "Pong!".                                                                                         |

`/defender` takes the player's `roblox_id`. Set the optional `ephemeral` to true to get a reply that only you can see.

The bot needs permission to view the chosen channel, send messages and embed links in it.

## API

| Route                        | Description                                               |
| ---------------------------- | --------------------------------------------------------- |
| `POST /roblox/boss-results`  | Sends the results of a boss fight to every chosen channel |
| `POST /discord/interactions` | Receives interactions from Discord                        |
| `GET /discord/health`        | Shows whether the Discord half is running                 |
| `GET /docs`                  | Swagger UI for the Roblox API                             |
| `GET /openapi.json`          | OpenAPI document for the Roblox API                       |

The full request and response schemas are in the [live API documentation](https://zathria.danonienko.dev/docs).

Every route under `/roblox` requires an API key:

```http
POST /roblox/boss-results
Authorization: Bearer <ROBLOX_API_KEY>
Content-Type: application/json
```

```json
{
	"BossName": "Crazy Robloxian",
	"GameMode": "Default",
	"Rank": "SS",
	"Score": 9500,
	"Time": "04:32",
	"Casualties": 1,
	"TotalDamageDealt": 120000,
	"PeakDPS": 850,
	"TeamComposition": [
		{
			"ID": "1",
			"Name": "Builderman",
			"Contribution": 1,
			"Damage": 120000,
			"Healing": 300,
			"Casualties": 1,
			"Cash": 1500,
			"XP": 800,
			"Loadout": ["Sword", "Medkit"]
		}
	],
	"Bonuses": ["Speedrun"],
	"Penalties": [],
	"GameVersion": "1.0.0",
	"PlaceVersion": 1
}
```

`Contribution` is a decimal, so `0.33` means 33%. The response counts the channels that did and did not receive the message:

```json
{ "message": "Boss results processed", "sent": 3, "failed": 0 }
```

Do not retry after a `200`, even if `failed` is above 0. Channels that already received the results would get them again.

## Development

### Requirements

- Node.js 22.23, 24.22 or 26.12, or a later release of the same major version
- A Discord App of your own, from the [Discord Developer Portal](https://discord.com/developers/applications)
- [uv](https://docs.astral.sh/uv/), only to lint the SQL migrations

### Setup

1. Install the dependencies:

   ```sh
   git clone https://github.com/Nostalgic-Proctors/Zathria.git
   cd Zathria
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and fill it in:

   | Variable                | Value                                                                                |
   | ----------------------- | ------------------------------------------------------------------------------------ |
   | `DISCORD_BOT_TOKEN`     | The bot token of your Discord App                                                    |
   | `ROBLOX_API_KEY`        | Any secret string. API requests must send the same one                               |
   | `ROBLOX_OPEN_CLOUD_KEY` | A Roblox Open Cloud API key, which only `/defender` needs. Without one, use any text |

   Create the Open Cloud key in the [Creator Dashboard](https://create.roblox.com/dashboard/credentials), with access to the experience and only the `universe-datastores.objects:read` permission. `/defender` reads the live data of real players, even in development.

3. In `discord.config.ts`, replace the ID and public key of the `development` app with those of your own app. Keep this change out of your commits.

4. Create the tables in the local database:

   ```sh
   npx cf d1 migrations apply f7fd6e61-8314-416d-82cd-07f1376362a0 --local
   ```

   Keep `--local`. Without it, the command targets the deployed database.

5. Start the dev server:

   ```sh
   npm run dev
   ```

   The Worker runs at `http://localhost:5173`, with Swagger UI at `/docs`.

### Using the Discord App locally

1. Invite your app to a test server with the `bot` and `applications.commands` scopes.
2. Register the slash commands in that server:

   ```sh
   npm run register-commands:development -- --guild=<server id>
   ```

   Do this again whenever you add a command or change its name, description or options.

3. Expose the dev server through an HTTPS tunnel, and add the tunnel's hostname to `server.allowedHosts` in `vite.config.ts`.
4. In the Developer Portal, set the app's **Interactions Endpoint URL** to `https://<tunnel hostname>/discord/interactions`.

### Commands

| Command                  | What it does                            |
| ------------------------ | --------------------------------------- |
| `npm run dev`            | Start the dev server                    |
| `npm test`               | Run all tests                           |
| `npm run check`          | Check formatting, lint and types        |
| `npm run format`         | Format the code                         |
| `npm run typecheck`      | Check types only                        |
| `npm run build`          | Build the Worker                        |
| `npm run lint:sql`       | Lint the SQL migrations                 |
| `npx vp test --coverage` | Run the tests and report their coverage |

### Project structure

```text
src/
  index.ts      Worker entrypoint, which mounts both halves
  discord/      Discord App, with one file or folder per feature
  roblox/       API routes, schemas and authentication
  lib/          Code shared by both halves
migrations/     D1 database migrations
scripts/        Slash command registration
test/
  node/         Tests for scripts/
  worker/       Tests for src/, run in the Workers runtime
```

It is built with [Hono](https://hono.dev), [discord-hono](https://discord-hono.luis.fun), [Zod](https://zod.dev) and [Vite+](https://viteplus.dev). [CLAUDE.md](CLAUDE.md) describes the architecture and conventions in more detail.

## Contributing and deployment

This project does not accept outside contributions. Only invited collaborators can open pull requests.

Collaborators open pull requests against `development`. Commits must be signed, because `staging` and `master` only accept signed commits. Before opening a pull request, run `npm run check` and `npm test`, which CI also runs.

Changes then move through two more branches, and GitHub Actions deploys each one after its checks pass:

| Branch        | Deploys to                                   |
| ------------- | -------------------------------------------- |
| `development` | Nothing                                      |
| `staging`     | Staging, at `zathria-staging.danonienko.dev` |
| `master`      | Production, at `zathria.danonienko.dev`      |

Each deploy applies new database migrations first. Slash commands are not registered automatically.

## License

Copyright © 2026 Danonienko. All rights reserved.

The source code is public to view, but it is not open source. You may not use, copy, modify or distribute it without written permission. See [LICENSE](LICENSE).
