import type { Context } from "hono";
import { StatusCodes } from "http-status-codes";

import Discord from "#discord/app/index.ts";

export default async function postDiscordInteractions(c: Context) {
	try {
		return await Discord.fetch(c.req.raw, c.env, c.executionCtx);
	} catch (error) {
		console.error(error);
		const message = error instanceof Error ? error.message : String(error);
		return c.json({ error: message }, StatusCodes.INTERNAL_SERVER_ERROR);
	}
}
