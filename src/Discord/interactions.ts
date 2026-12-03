import type { Context } from "hono";
import { StatusCodes } from "http-status-codes";
import Discord from "./index";

/** Handles POST /discord/interactions by delegating signed requests to the Discord handler. */
export async function postDiscordInteractions(c: Context<{ Bindings: Env }>) {
	try {
		return await Discord.fetch(c.req.raw, c.env, c.executionCtx);
	} catch (error) {
		return c.json({ error }, StatusCodes.INTERNAL_SERVER_ERROR);
	}
}
