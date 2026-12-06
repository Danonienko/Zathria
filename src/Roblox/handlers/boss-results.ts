import type { Context } from "hono";
import { StatusCodes } from "http-status-codes";
import { BossResultsSchema } from "../zod";
import { sendBossResults } from "../discord";

/** Handles POST /roblox/boss-results. Expects the bearer-token middleware to run first. */
export async function postBossResults(c: Context<{ Bindings: Env }>) {
	const body: unknown = await c.req.json().catch(() => undefined);
	if (body === undefined) {
		return c.json({ error: "Request body must be valid JSON" }, StatusCodes.BAD_REQUEST);
	}

	const parsed = BossResultsSchema.safeParse(body);
	if (!parsed.success) {
		// Each issue carries the field path (e.g. ["Team", "xKenis", "Damage"]) and what was wrong.
		const issues = parsed.error.issues.map((issue) => ({
			path: issue.path.join("."),
			message: issue.message,
		}));
		return c.json({ error: "Invalid boss results payload", issues }, StatusCodes.BAD_REQUEST);
	}

	const { DISCORD_APP_TOKEN: botToken, DISCORD_BOSS_CHANNEL_ID: channelId } = c.env;
	if (!botToken || !channelId) {
		return c.json(
			{ error: "Discord boss results bot or channel is not configured" },
			StatusCodes.INTERNAL_SERVER_ERROR,
		);
	}

	try {
		const response = await sendBossResults(botToken, channelId, parsed.data);
		if (response.ok) {
			return c.json({ status: "ok" }, StatusCodes.OK);
		}
		// Discord's error body explains why it rejected the embed; log it for `wrangler tail` rather than
		// exposing it to the caller.
		console.error("Discord rejected boss results message", response.status, await response.text());
	} catch (error) {
		console.error("Failed to reach Discord to post boss results", error);
	}

	return c.json({ error: "Failed to deliver boss results to Discord" }, StatusCodes.BAD_GATEWAY);
}
