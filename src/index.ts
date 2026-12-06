import { Hono } from "hono";
import { postDiscordInteractions } from "./Discord/interactions";
import { requireRobloxBearerToken } from "./Roblox/auth";
import { postBossResults } from "./Roblox/handlers/boss-results";
import { getWeaponEmojis } from "./Roblox/handlers/weapon-emojis";
import { getHealth } from "./health";

const app = new Hono<{ Bindings: Env }>();

app.get("/", getHealth);

app.post("/discord/interactions", postDiscordInteractions);

app.post("/roblox/boss-results", requireRobloxBearerToken, postBossResults);

app.get("/roblox/weapon-emojis", requireRobloxBearerToken, getWeaponEmojis);

export default { ...app };
