import { createRest } from "discord-hono";
import type { APIEmoji, RESTGetAPIApplicationEmojisResult } from "discord-api-types/v10";

/** The markup Discord renders as an emoji inside message text, e.g. `<:Fire_Staff:123>` or `<a:Spin:456>`. */
export function emojiMarkup(emoji: Pick<APIEmoji, "id" | "name" | "animated">): string {
	return emoji.animated ? `<a:${emoji.name}:${emoji.id}>` : `<:${emoji.name}:${emoji.id}>`;
}

/** Lists the application's emojis. Throws with Discord's status and error body when the request fails. */
export async function fetchApplicationEmojis(botToken: string, applicationId: string): Promise<APIEmoji[]> {
	const rest = createRest(botToken);
	const response = await rest("GET", "/applications/{application.id}/emojis", [applicationId]);
	if (!response.ok) {
		throw new Error(`Discord returned HTTP ${response.status}: ${await response.text()}`);
	}
	const body = (await response.json()) as RESTGetAPIApplicationEmojisResult;
	return body.items;
}

/** Maps each named emoji to its markup, keys sorted. Emojis without a name are skipped. */
export function buildWeaponEmojiMap(emojis: readonly APIEmoji[]): Record<string, string> {
	const named = emojis
		.filter((emoji): emoji is APIEmoji & { name: string } => typeof emoji.name === "string")
		.sort((a, b) => a.name.localeCompare(b.name));
	return Object.fromEntries(named.map((emoji) => [emoji.name, emojiMarkup(emoji)]));
}
