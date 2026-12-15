import { Hono } from "hono";
import { StatusCodes } from "http-status-codes";

import postDiscordInteractions from "#discord/handlers/postDiscordInteractions.ts";
import postBossResults from "#roblox/postBossResults.ts";

const app = new Hono<{ Bindings: Env }>();

app.get("/", (c) => c.text("Hello, world!", StatusCodes.OK));

app.post("/discord/interactions", postDiscordInteractions);

app.post("/roblox/boss-results", postBossResults);

// oxlint-disable-next-line typescript/no-misused-spread
export default { ...app } satisfies ExportedHandler<Env>;
