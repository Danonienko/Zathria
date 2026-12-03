import type { Context } from "hono";
import { StatusCodes } from "http-status-codes";
import { sendBossResultsEmbed } from "./discord";
import { BossResultsSchema } from "./zod";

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

	const webhookUrl = c.env.DISCORD_WEBHOOK_URL;
	if (!webhookUrl) {
		return c.json({ error: "Discord `boss-results` webhook is not configured" }, StatusCodes.INTERNAL_SERVER_ERROR);
	}

	try {
		const discordResponse = await sendBossResultsEmbed(webhookUrl, parsed.data);
		if (discordResponse.ok) {
			return c.json({ status: "ok" }, StatusCodes.OK);
		}
	} catch {
		// Network failure: fall through to the same 502 as a rejected webhook call.
	}

	return c.json({ error: "Failed to deliver boss results to Discord" }, StatusCodes.BAD_GATEWAY);
}
