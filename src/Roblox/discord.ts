import { makeEmbed, makeEmbedAuthor, makeEmbedField, makeEmbedFooter, webhook } from "discord-hono";
import type { RESTPostAPIWebhookWithTokenJSONBody } from "discord-api-types/v10";
import type { BossResults, PlayerData } from "./zod";

// Discord embed limits: https://discord.com/developers/docs/resources/message#embed-object-embed-limits
const FIELD_VALUE_LIMIT = 1024;
const NONE = "None";

const BOT_USERNAME = "Zathria";
const BOT_AVATAR_URL =
	"https://media.discordapp.net/attachments/1575982243166294016/1578102886976458836/Zathria_2023.png?ex=6b12fa57&is=6b11a8d7&hm=4901aa8976dad65367da0632225e93468804760b728e22cf528e108f50da5248&format=webp&quality=lossless";
const BOSS_ICON_URL =
	"https://cdn.discordapp.com/attachments/1468676754888458490/1578097612714811483/NPC-Kadee.png?ex=6b12f56e&is=6b11a3ee&hm=933871080bc0ae551941b7bfb158854653f943f3ebeaacc69c12d7a061eeb5b5&";
const MODE_IMAGE_URL =
	"https://media.discordapp.net/attachments/1468676754888458490/1578102555924373575/ModeButton_Legacy2.png?ex=6b12fa09&is=6b11a889&hm=83d6328690ed60e70c7cae872c386178e7b4b592afd44e5b2ba3db461da26468&format=webp&quality=lossless";
const RANK_THUMBNAIL_URL =
	"https://cdn.discordapp.com/attachments/1468676754888458490/1578097797683486771/DTSSSSRank.png?ex=6b12f59a&is=6b11a41a&hm=5822269f3ce8b239fc45f142efe2a000a95ef3ece48de79641a917962d3e8b08&";
const FOOTER_ICON_URL =
	"https://media.discordapp.net/attachments/1575982243166294016/1578103735559655494/2023DiscordLogo.png?ex=6b12fb22&is=6b11a9a2&hm=e03c75b90a89f02d2f02e0fa11a40df714be685331f3155ed4f3e200045cff58&format=webp&quality=lossless";
const FOOTER_TEXT = "Defend the Statue • Version: v0.9.0 WIP (ID: 0)";
const EMBED_COLOR = 0xff33; // 65331

function truncate(text: string, limit: number): string {
	return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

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
	const author = makeEmbedAuthor(`${data.BossName} (${data.GameMode})`).icon_url(BOSS_ICON_URL).toJSON();
	const footer = makeEmbedFooter(FOOTER_TEXT).icon_url(FOOTER_ICON_URL).toJSON();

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
		.image({ url: MODE_IMAGE_URL })
		.thumbnail({ url: RANK_THUMBNAIL_URL })
		.footer(footer)
		.fields([
			buildTeamField(data.Team),
			makeEmbedField("Bonuses", joinOrNone(data.Bonuses)).toJSON(),
			makeEmbedField("Penalties", joinOrNone(data.Penalties)).toJSON(),
		])
		.toJSON();
}

/** Builds the webhook body for a boss-results payload. Mentions are disabled so player names never ping. */
export function buildBossResultsWebhookBody(data: BossResults): RESTPostAPIWebhookWithTokenJSONBody {
	return {
		username: BOT_USERNAME,
		avatar_url: BOT_AVATAR_URL,
		allowed_mentions: { parse: [] },
		embeds: [buildEmbed(data)],
	};
}

/** Posts the boss-results embed to a Discord webhook. Returns the raw Discord response so the caller can check `ok`. */
export function sendBossResults(webhookUrl: string, data: BossResults) {
	return webhook(webhookUrl, buildBossResultsWebhookBody(data));
}
