import { describe, it, expect } from "vitest";
import { BossResultsSchema, PlayerDataSchema } from "../../src/Roblox/zod";

const validPlayer = {
	UserID: 123,
	Damage: 1000,
	Healing: 50,
	Cash: 300,
	XP: 75,
	Contribution: 0.42,
	Casualties: 2,
	Loadout: ["Rifle", "Medkit"],
};

const validResults = {
	GameMode: "Boss",
	BossName: "Sir Kadee",
	TotalCasualties: 2,
	TotalDamage: 1000,
	PeakDPS: 250,
	BossTime: 312.5,
	BossScore: 9000,
	BossRank: 1,
	Team: { "123": validPlayer },
	Bonuses: ["FirstKill"],
	Penalties: [],
};

describe("PlayerDataSchema", () => {
	it("accepts a well-formed player entry", () => {
		expect(PlayerDataSchema.parse(validPlayer)).toEqual(validPlayer);
	});

	it("rejects a missing field", () => {
		const { UserID: _omitted, ...rest } = validPlayer;
		expect(PlayerDataSchema.safeParse(rest).success).toBe(false);
	});

	it("rejects a non-numeric stat", () => {
		expect(PlayerDataSchema.safeParse({ ...validPlayer, Damage: "1000" }).success).toBe(false);
	});

	it("rejects a Loadout that is not an array of strings", () => {
		expect(PlayerDataSchema.safeParse({ ...validPlayer, Loadout: [1, 2] }).success).toBe(false);
	});
});

describe("BossResultsSchema", () => {
	it("accepts a well-formed boss result", () => {
		expect(BossResultsSchema.parse(validResults)).toEqual(validResults);
	});

	it("accepts an empty team", () => {
		expect(BossResultsSchema.safeParse({ ...validResults, Team: {} }).success).toBe(true);
	});

	it("rejects a team entry that is not a valid player", () => {
		const result = BossResultsSchema.safeParse({ ...validResults, Team: { "123": { UserID: 123 } } });
		expect(result.success).toBe(false);
	});

	it("rejects a missing BossName", () => {
		const { BossName: _omitted, ...rest } = validResults;
		expect(BossResultsSchema.safeParse(rest).success).toBe(false);
	});

	it("rejects a non-string GameMode", () => {
		expect(BossResultsSchema.safeParse({ ...validResults, GameMode: 1 }).success).toBe(false);
	});

	it("rejects non-array Bonuses", () => {
		expect(BossResultsSchema.safeParse({ ...validResults, Bonuses: "FirstKill" }).success).toBe(false);
	});
});
