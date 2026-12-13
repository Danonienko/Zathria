import { Hono } from "hono";
import { postDiscordInteractions } from "./Discord/handlers/interactions";
import { requireRobloxBearerToken } from "./Roblox/auth";
import { postBossResults } from "./Roblox/handlers/boss-results";
import { getHealth } from "./health";

const app = new Hono<{ Bindings: Env }>();

app.get("/", getHealth);

app.post("/discord/interactions", postDiscordInteractions);

app.post("/roblox/boss-results", requireRobloxBearerToken, postBossResults);

export default { ...app };
