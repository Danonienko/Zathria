import { makeEmbed, makeEmbedAuthor, makeEmbedImage } from "discord-hono";

import type { BossResults } from "#roblox/schemas/BossResultSchema.ts";

import { getRankImage } from "./GameData.ts";

export function buildBossResultsEmbed(bossResults: BossResults) {
	return makeEmbed()
		.author(makeEmbedAuthor(`${bossResults.BossName} (${bossResults.GameMode})`))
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
						`${player.Name} (${(player.Contribution * 100).toFixed(1)}%)`,
						`Damage: ${player.Damage} | Healing: ${player.Healing} | Casualties: ${player.Casualties} | Cash: ${player.Cash} | XP: ${player.XP}`,
					].join("\n")
				).join("\n"),
			].join("\n")
		)
		.thumbnail(makeEmbedImage(getRankImage(bossResults.Rank)));
}
