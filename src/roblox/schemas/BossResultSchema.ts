import { z } from "@hono/zod-openapi";

export const RankSchema = z.enum(["Omega Plus", "Omega", "SSS", "SS", "S", "A", "B", "C", "D", "F"]).openapi("Rank");

export const GameModeSchema = z
	.enum([
		"Casual",
		"Default",
		"Legacy",
		"Competitive",
		"Rush Hour",
		"ULTRADEFENSE",
		"Custom",
		"Elysium",
		"DEMONHUNTERS MUST DIE",
		"Hyperstyle Glory",
		"Combo Mad Catharsis",
	])
	.openapi("GameMode");

export const BossNameSchema = z
	.enum([
		"Insert Tool Noob",
		"Crazy Robloxian",
		"Extremis",
		"Giant Armored Noob",
		"Aerial Nightmare",
		"N.D.B.D. Captain",
		"NX-1024",
		"NF-2401",
		"Viper Squadron",
		"Sir Kadee",
	])
	.openapi("BossName");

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
		BossName: BossNameSchema,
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
export type BossName = z.infer<typeof BossNameSchema>;
