import { z } from "@hono/zod-openapi";

export const RankSchema = z.enum(["Omega Plus", "Omega", "SSS", "SS", "S", "A", "B", "C", "D", "F"]);

export const GameModeSchema = z.enum([
	"Casual",
	"Normal",
	"Legacy",
	"Competitive",
	"CMC",
	"DMD",
	"Hyperstyle Glory",
	"Rush Hour",
	"Custom",
]);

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
		GameMode: GameModeSchema,
		Rank: RankSchema,
		Score: z.number(),
		Time: z.string(),
		Casualties: z.number(),
		TotalDamageDealt: z.number(),
		PeakDPS: z.number(),
		TeamComposition: z.array(PlayerSchema),
		Bonuses: z.array(z.string()),
		Penalties: z.array(z.string()),
		GameVersion: z.string(),
		PlaceVersion: z.number().int().nonnegative(),
	})
	.readonly()
	.openapi("BossResults");

export default BossResultsSchema;
export type Player = z.infer<typeof PlayerSchema>;
export type BossResults = z.infer<typeof BossResultsSchema>;
export type Rank = z.infer<typeof RankSchema>;
export type GameMode = z.infer<typeof GameModeSchema>;
