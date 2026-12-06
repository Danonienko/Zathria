import type { Context } from "hono";
import { StatusCodes } from "http-status-codes";
import { buildWeaponEmojiMap, fetchApplicationEmojis } from "../emoji";

/**
 * Handles GET /roblox/weapon-emojis. Expects the bearer-token middleware to run first.
 * Returns `{ "<name>": "<:name:id>" }` for every emoji on the application, so the Roblox plugin can build its
 * WeaponEmojis module without ever holding the bot token.
 */
export async function getWeaponEmojis(c: Context<{ Bindings: Env }>) {
	const { DISCORD_APP_TOKEN: botToken, DISCORD_APP_ID: applicationId } = c.env;
	if (!botToken || !applicationId) {
		return c.json(
			{ error: "Discord bot token or application ID is not configured" },
			StatusCodes.INTERNAL_SERVER_ERROR,
		);
	}

	try {
		const emojis = await fetchApplicationEmojis(botToken, applicationId);
		return c.json(buildWeaponEmojiMap(emojis), StatusCodes.OK);
	} catch (error) {
		// The error carries Discord's status and body, which never contain the bot token. Log it for `wrangler tail`.
		console.error("Failed to list application emojis", error);
		return c.json({ error: "Failed to fetch emojis from Discord" }, StatusCodes.BAD_GATEWAY);
	}
}
