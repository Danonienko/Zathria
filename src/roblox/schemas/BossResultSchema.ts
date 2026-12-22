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
	.openapi("Player");

const BossResultSchema = z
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
	.openapi("BossResult");

export type Player = z.infer<typeof PlayerSchema>;
export type BossResult = z.infer<typeof BossResultSchema>;

export default BossResultSchema;
