import { z } from "zod";

/** The game saves some fields as JSON text inside a string. */
function jsonString<T extends z.ZodType>(schema: T) {
	return z
		.string()
		.transform((text, ctx): unknown => {
			try {
				return JSON.parse(text);
			} catch {
				ctx.addIssue({ code: "custom", message: "Invalid JSON" });
				return z.NEVER;
			}
		})
		.pipe(schema);
}

/** An object with any keys. Roblox saves an empty table as `[]`, even when it would otherwise be an object. */
function table<T extends z.ZodType>(value: T) {
	return z.union([z.record(z.string(), value), z.tuple([]).transform((): Record<string, z.output<T>> => ({}))]);
}

/** A table that was empty in the sample, so the type of its content is not known yet. */
const unknownTable = z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]);

const colorSchema = z.tuple([z.number(), z.number(), z.number()]);

/** `Class` is missing on building tools, repair hammers, consumables and some weapons. */
const arsenalItemSchema = z.object({
	Mastery: z.number(),
	UsageTime: z.number(),
	IconID: z.string().optional(),
	Class: z.string().optional(),

	Kills: z.number().optional(),
	Uses: z.number().optional(),
	BuffsApplied: z.number().optional(),
	StructuresPlaced: z.number().optional(),
	TotalRepairs: z.number().optional(),
	TotalSupport: z.number().optional(),

	Accessory: z.boolean().optional(),
	BTools: z.boolean().optional(),
	Consumable: z.boolean().optional(),
	FishingRod: z.boolean().optional(),
	RepairHammer: z.boolean().optional(),
	Spellbook: z.boolean().optional(),
	SupportItem: z.boolean().optional(),
});

const gamblingSchema = z.object({
	Gambles: z.number(),
	Positives: z.number(),
	Negatives: z.number(),
	Probability: z.number(),
	Outcomes: table(z.object({ Icon: z.string(), Frequency: z.number() })),
});

/** Every stat is optional, because players may not have the ones added in later updates. */
const personalSchema = z
	.object({
		/** Year, month and day without leading zeros, such as `2023:6:30`. */
		FirstPlayed: z.string(),

		// Time
		CareerTime: z.number(),
		InGameTime: z.number(),
		InMenuTime: z.number(),
		MageHours: z.number(),
		MeleeHours: z.number(),
		RangedHours: z.number(),
		SummonerHours: z.number(),

		// Combat
		Kills: z.number(),
		MageKills: z.number(),
		MeleeKills: z.number(),
		RangedKills: z.number(),
		SummonerKills: z.number(),
		DamageDealt: z.number(),
		MageDamage: z.number(),
		MeleeDamage: z.number(),
		RangedDamage: z.number(),
		SummonerDamage: z.number(),
		BossesDefeated: z.number(),
		MiniBossesDefeated: z.number(),
		HeadshotsLanded: z.number(),
		Deaths: z.number(),
		LivesLost: z.number(),
		LivesSaved: z.number(),

		// Matches
		MatchesPlayed: z.number(),
		Victories: z.number(),
		Defeats: z.number(),
		Abandons: z.number(),
		WavesCompleted: z.number(),
		NoCasualtyStreaks: z.number(),
		FullStatueHP: z.number(),
		EventsCompleted: z.number(),
		ChallengesCompleted: z.number(),
		TasksCompleted: z.number(),
		MinigamesPlayed: z.number(),

		// Score, experience and averages
		XPEarned: z.number(),
		LobbyXPEarned: z.number(),
		ScoreEarned: z.number(),
		ScoreLost: z.number(),
		CompScore: z.number(),
		PeakComp: z.number(),
		DSR: z.number(),
		EconomyAverage: z.number(),
		MatchmakingAverage: z.number(),
		SupportAverage: z.number(),
		TeamworkAverage: z.number(),

		// Teamwork and support
		TeamBonuses: z.number(),
		TeamPenalties: z.number(),
		UniqueBonuses: z.number(),
		UniqueTeamScore: z.number(),
		Healing: z.number(),
		HealingReceived: z.number(),
		AlliesHealed: z.number(),
		AlliesBuffed: z.number(),
		BuffsReceived: z.number(),
		AmmoCrates: z.number(),
		ConsumablesUsed: z.number(),

		// Structures
		StructuresBuilt: z.number(),
		StructuresPlaced: z.number(),
		RepairsApplied: z.number(),
		RepairsNeglected: z.number(),
		PropertyDestruction: z.number(),

		// Economy
		CashEarned: z.number(),
		CashSpent: z.number(),
		CashReserved: z.number(),
		CashDonated: z.number(),
		CashBonus: z.number(),
		DonationsMade: z.number(),
		ItemsBought: z.number(),
		ItemsSold: z.number(),
		InventorySorts: z.number(),

		// Style points
		DHStylePoints: z.number(),
		DIStylePoints: z.number(),
		RGStylePoints: z.number(),
		VayrStylePoints: z.number(),

		// Minigames and side activities
		BankRobValue: z.number(),
		BowlingPins: z.number(),
		CheckpointsPassed: z.number(),
		CreditsBattleScore: z.number(),
		CreditsBattlesEncountered: z.number(),
		FishCaught: z.number(),
		FishSalary: z.number(),
		HighestLap: z.number(),
		IronCafeScore: z.number(),
		LapsComplete: z.number(),
		PagesCollected: z.number(),
		PaintballTags: z.number(),
		PlayersStruck: z.number(),
		PythonScore: z.number(),
		RomartSalary: z.number(),
		RomartTasks: z.number(),
		SkatingScore: z.number(),
		ValuablesRobbed: z.number(),
	})
	.partial();

const careerSchema = z.object({
	Personal: personalSchema,
	/** Usage of each item, by item name. */
	Arsenal: table(arsenalItemSchema),
	/** Description of each specialty, by specialty name. */
	Specialties: table(z.string()).optional(),
	Gambling: gamblingSchema.optional(),
	Library: z.array(z.string()).optional(),
	Almanac: z.array(z.string()).optional(),
	TSOD: unknownTable.optional(),
});

const taskSchema = z.object({
	Description: z.string(),
	Difficulty: z.number(),
	Progress: z.number(),
	Requirement: z.number(),
	Reward: z.number(),
});

/**
 * The data that the game saves for a player. Written from the data of a single player, so only the fields that
 * describe a player's progress are required. Fields that are not listed here are removed.
 */
export const defenderDataSchema = z.object({
	Level: z.number(),
	XP: z.number(),
	Career: jsonString(careerSchema),

	Achievements: jsonString(z.array(z.string())).optional(),
	Titles: jsonString(z.array(z.string())).optional(),
	ChatTags: jsonString(z.array(z.string())).optional(),
	BadgeVersions: jsonString(unknownTable).optional(),
	Perks: unknownTable.optional(),

	/** Active tasks, by task name. */
	Tasks: table(taskSchema).optional(),
	TasksCompleted: jsonString(z.array(z.string())).optional(),
	Challenges: unknownTable.optional(),
	ModifiersCompleted: jsonString(unknownTable).optional(),

	/** Slot number of each equipped emote, by emote name. */
	EmotesEquipped: jsonString(table(z.number())).optional(),
	/** Key of each action, by action name, grouped by item. */
	Keybinds: jsonString(table(table(z.string()))).optional(),
	/** Color of each part as red, green and blue from 0 to 1, by part name, grouped by item. */
	Palettes: table(table(colorSchema)).optional(),
	Preferences: table(z.union([z.boolean(), z.number(), z.string()])).optional(),
	Presets: unknownTable.optional(),
	BoomboxMusic: unknownTable.optional(),
	CustomMenuID: z.string().optional(),

	DataID: z.number().optional(),
	HoldBYF: z.boolean().optional(),
	JobId: z.string().optional(),
});

export type DefenderData = z.infer<typeof defenderDataSchema>;

/** The data store entry that Roblox returns. The value of a deleted entry is not checked. */
export const defenderSchema = z
	.discriminatedUnion("state", [
		z.object({ state: z.literal("DELETED") }),
		z.object({ state: z.enum(["ACTIVE", "STATE_UNSPECIFIED"]), value: defenderDataSchema }),
	])
	.readonly();

export type Defender = z.infer<typeof defenderSchema>;
