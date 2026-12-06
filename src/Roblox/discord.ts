import { createRest, makeEmbed, makeEmbedAuthor, makeEmbedField, makeEmbedFooter } from "discord-hono";
import type { RESTPostAPIChannelMessageJSONBody } from "discord-api-types/v10";
import type { BossResults, PlayerData } from "./zod";
import { ASSETS } from "./assets";

// Discord embed limits: https://discord.com/developers/docs/resources/message#embed-object-embed-limits
const FIELD_VALUE_LIMIT = 1024;
const NONE = "None";

const FOOTER_TEXT = "Defend the Statue • Version: v0.9.0 WIP (ID: 0)";
const EMBED_COLOR = 0xff33; // 65331

/**
 * Returns `text` unchanged if it is at most `limit` characters. Otherwise cuts it to `limit - 1` characters and
 * appends an ellipsis, so the result is exactly `limit` characters long.
 */
function truncate(text: string, limit: number): string {
	return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

/**
 * Joins items with ", " for use as an embed field value, truncated to Discord's field value limit.
 * Returns `NONE` ("None") when the list is empty.
 */
function joinOrNone(items: readonly string[]): string {
	return items.length > 0 ? truncate(items.join(", "), FIELD_VALUE_LIMIT) : NONE;
}

function formatPlayer(name: string, player: PlayerData): string {
	const contribution = Math.round(player.Contribution * 100);
	return [
		`__**${name}**__ (${contribution}%)`,
		`-# Damage: ${player.Damage} | Healing: ${player.Healing} | Casualties: ${player.Casualties} | Cash: ${player.Cash} | XP: ${player.XP}`,
	].join("\n");
}

function buildTeamField(team: BossResults["Team"]) {
	const lines = Object.entries(team).map(([name, player]) => formatPlayer(name, player));
	const value = lines.length > 0 ? truncate(lines.join("\n"), FIELD_VALUE_LIMIT) : NONE;
	return makeEmbedField("Team Composition", value).toJSON();
}

function buildEmbed(data: BossResults) {
	const author = makeEmbedAuthor(`${data.BossName} (${data.GameMode})`).icon_url(ASSETS.Bosses.SirKadee).toJSON();
	const footer = makeEmbedFooter(FOOTER_TEXT).icon_url(ASSETS.Misc.FooterIcon).toJSON();

	const description = [
		`Score: ${data.BossScore}`,
		`Time: ${data.BossTime}`,
		`Casualties: ${data.TotalCasualties}`,
		`Damage Dealt: ${data.TotalDamage}`,
		`-# *Peak DPS: ${data.PeakDPS} dmg/s*`,
	].join("\n");

	return makeEmbed()
		.color(EMBED_COLOR)
		.author(author)
		.title("Boss Results")
		.description(description)
		.image({ url: ASSETS.Modes.Legacy })
		.thumbnail({ url: ASSETS.Ranks.SSS })
		.footer(footer)
		.fields([
			buildTeamField(data.Team),
			makeEmbedField("Bonuses", joinOrNone(data.Bonuses)).toJSON(),
			makeEmbedField("Penalties", joinOrNone(data.Penalties)).toJSON(),
		])
		.toJSON();
}

/** Builds the channel message body for a boss-results payload. Mentions are disabled so player names never ping. */
export function buildBossResultsMessageBody(data: BossResults): RESTPostAPIChannelMessageJSONBody {
	return {
		allowed_mentions: { parse: [] },
		embeds: [buildEmbed(data)],
	};
}

/**
 * Posts the boss-results embed to a channel as the bot. Bot messages are the only path that renders
 * application emoji. Returns the raw Discord response so the caller can check `ok`.
 */
export function sendBossResults(botToken: string, channelId: string, data: BossResults) {
	const rest = createRest(botToken);
	return rest("POST", "/channels/{channel.id}/messages", [channelId], buildBossResultsMessageBody(data));
}
