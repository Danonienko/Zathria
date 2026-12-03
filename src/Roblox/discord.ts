import { makeEmbed, makeEmbedField, webhook } from "discord-hono";
import type { BossResults, PlayerData } from "./zod";

// Discord embed limits: https://discord.com/developers/docs/resources/message#embed-object-embed-limits
const TITLE_LIMIT = 256;
const DESCRIPTION_LIMIT = 4096;
const FIELD_VALUE_LIMIT = 1024;
const EMBED_COLOR = 0x5865f2;

function truncate(text: string, limit: number): string {
	return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

function formatList(items: readonly string[]): string {
	return items.length > 0 ? truncate(items.join(", "), FIELD_VALUE_LIMIT) : "None";
}

function formatPlayer(name: string, player: PlayerData): string {
	return [
		name.padEnd(20),
		`Dmg ${player.Damage}`.padEnd(14),
		`Heal ${player.Healing}`.padEnd(14),
		`Cash ${player.Cash}`.padEnd(14),
		`XP ${player.XP}`.padEnd(12),
		`Contrib ${player.Contribution}`.padEnd(16),
		`Cas ${player.Casualties}`,
	].join("");
}

function formatTeam(team: BossResults["Team"]): string {
	const lines = Object.entries(team).map(([name, player]) => formatPlayer(name, player));
	if (lines.length === 0) {
		return "No players";
	}
	return truncate(`\`\`\`\n${lines.join("\n")}\n\`\`\``, DESCRIPTION_LIMIT);
}

function field(name: string, value: string, inline: boolean) {
	return makeEmbedField(name, truncate(value, FIELD_VALUE_LIMIT)).inline(inline).toJSON();
}

/** Builds a Discord embed summarising a validated boss-results payload. */
export function buildBossResultsEmbed(results: BossResults) {
	return makeEmbed()
		.title(truncate(`Boss Results: ${results.GameMode}`, TITLE_LIMIT))
		.color(EMBED_COLOR)
		.description(formatTeam(results.Team))
		.fields([
			field("Boss Time", String(results.BossTime), true),
			field("Boss Score", String(results.BossScore), true),
			field("Boss Rank", String(results.BossRank), true),
			field("Total Casualties", String(results.TotalCasualties), true),
			field("Bonuses", formatList(results.Bonuses), false),
			field("Penalties", formatList(results.Penalties), false),
		])
		.timestamp(new Date().toISOString())
		.toJSON();
}

/**
 * Posts the boss-results embed to a Discord webhook URL via discord-hono's `webhook` helper.
 * Mentions are disabled so player names can never ping anyone. Returns the raw Discord response
 * so the caller can check `ok`.
 */
export function sendBossResultsEmbed(webhookUrl: string, results: BossResults) {
	return webhook(webhookUrl, {
		embeds: [buildBossResultsEmbed(results)],
		allowed_mentions: { parse: [] },
	});
}
