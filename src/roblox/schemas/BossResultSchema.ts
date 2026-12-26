import { z } from "@hono/zod-openapi";

export const PlayerSchema = z
	.object({
		ID: z.string(),
		Name: z.string(),
		Contribution: z.number(),
		Damage: z.number(),
		Healing: z.number(),
		Casualties: z.number(),
		Cash: z.number(),
		XP: z.number(),
		Loadout: z.array(z.string()),
	})
	.readonly()
	.openapi("Player");

const BossResultsSchema = z
	.object({
		BossName: z.string(),
		GameMode: z.string(),
		Rank: z.string(),
		Score: z.number(),
		Time: z.string(),
		Casualties: z.number(),
		TotalDamageDealt: z.number(),
		PeakDPS: z.number(),
		TeamComposition: z.array(PlayerSchema),
	})
	.readonly()
	.openapi("BossResult");

export type Player = z.infer<typeof PlayerSchema>;
export type BossResults = z.infer<typeof BossResultsSchema>;

export default BossResultsSchema;
