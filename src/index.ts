import { Hono } from "hono";
import { StatusCodes } from "http-status-codes";
import { postDiscordInteractions } from "./Discord/interactions";
import { requireRobloxBearerToken } from "./Roblox/auth";
import { getHealth } from "./health";

const app = new Hono<{ Bindings: Env }>();

app.get("/", getHealth);

app.post("/discord/interactions", postDiscordInteractions);

app.post("/roblox/boss-results", requireRobloxBearerToken, (c) =>
	c.json({ error: "Endpoint not implemented" }, StatusCodes.NOT_IMPLEMENTED),
);

export default { ...app };
