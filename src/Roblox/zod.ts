import { z } from "zod";

export const PlayerDataSchema = z
	.object({
		UserID: z.number(),
		Damage: z.number(),
		Healing: z.number(),
		Cash: z.number(),
		XP: z.number(),
		Contribution: z.number(),
		Casualties: z.number(),
		Loadout: z.array(z.string()),
	})
	.readonly();

export const BossResultsSchema = z
	.object({
		GameMode: z.string(),
		BossName: z.string(),
		TotalCasualties: z.number(),
		TotalDamage: z.number(),
		PeakDPS: z.number(),
		BossTime: z.number(),
		BossScore: z.number(),
		BossRank: z.number(),
		Team: z.record(z.string(), PlayerDataSchema),
		Bonuses: z.array(z.string()),
		Penalties: z.array(z.string()),
	})
	.readonly();

export type PlayerData = z.infer<typeof PlayerDataSchema>;
export type BossResults = z.infer<typeof BossResultsSchema>;
