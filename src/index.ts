import { Hono } from "hono";
import { StatusCodes } from "http-status-codes";
import Discord from "./Discord";
import { requireRobloxBearerToken } from "./Roblox/auth";

const app = new Hono<{ Bindings: Env }>();

app.get("/", (c) => c.text("Hello World!", StatusCodes.OK));

app.post("/discord/interactions", async (c) => {
	try {
		return await Discord.fetch(c.req.raw, c.env, c.executionCtx);
	} catch (error) {
		return c.json({ error }, StatusCodes.INTERNAL_SERVER_ERROR);
	}
});

app.post("/roblox/boss-results", requireRobloxBearerToken, (c) =>
	c.json({ error: "Endpoint not implemented" }, StatusCodes.NOT_IMPLEMENTED),
);

export default { ...app };
