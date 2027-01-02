import { makeEmbed, makeEmbedAuthor, makeEmbedField, makeEmbedFooter, makeEmbedImage } from "discord-hono";

import type { BossResults } from "#roblox/schemas/bossResultSchema.ts";

import { getBossImage, getBrandingImage, getGameModeImage, getRankColor, getRankImage } from "./gameData.ts";

export function buildBossResultsEmbed(bossResults: BossResults) {
	const embed = makeEmbed()
		.author(
			makeEmbedAuthor(`${bossResults.BossName} (${bossResults.GameMode})`).icon_url(getBossImage(bossResults.BossName))
		)
		.description(
			[
				"### Boss Results",
				`Score: ${bossResults.Score}`,
				`Time: ${bossResults.Time}`,
				`Casualties: ${bossResults.Casualties}`,
				`Damage Dealt: ${bossResults.TotalDamageDealt}`,
				`-# *Peak DPS: ${bossResults.PeakDPS}/s*`,
				"### Team Composition",
				bossResults.TeamComposition.map((player) =>
					[
						`__**${player.Name}**__ (${(player.Contribution * 100).toFixed(0)}%)`,
						`-# Damage: ${player.Damage} | Healing: ${player.Healing} | Casualties: ${player.Casualties} | Cash: ${player.Cash} | XP: ${player.XP}`,
					].join("\n")
				).join("\n"),
			].join("\n")
		)
		.fields([
			makeEmbedField("Bonuses", bossResults.Bonuses.length > 0 ? bossResults.Bonuses.join(", ") : "None").inline(true),
			makeEmbedField("Penalties", bossResults.Penalties.length > 0 ? bossResults.Penalties.join(", ") : "None").inline(
				true
			),
		])
		.thumbnail(makeEmbedImage(getRankImage(bossResults.Rank)))
		.footer(
			makeEmbedFooter(
				`Defend the Statue • Version: ${bossResults.GameVersion} (ID: ${bossResults.PlaceVersion})`
			).icon_url(getBrandingImage("Discord Logo"))
		)
		.timestamp(new Date().toISOString())
		.color(getRankColor(bossResults.Rank));

	const gameModeImage = getGameModeImage(bossResults.GameMode);
	if (gameModeImage) embed.image(makeEmbedImage(gameModeImage));

	return embed;
}
