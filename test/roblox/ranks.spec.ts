import { describe, it, expect } from "vitest";
import { EnumBossRank, RANK_THUMBNAIL } from "../../src/Roblox/ranks";
import { ASSETS } from "../../src/Roblox/assets";

// BossRank is sent by the game as a number, so these values are a contract with the Roblox side.
describe("EnumBossRank", () => {
	it("keeps the wire values the game sends", () => {
		expect(EnumBossRank.OmegaPlus).toBe(1);
		expect(EnumBossRank.Omega).toBe(2);
		expect(EnumBossRank.F).toBe(10);
	});
});

describe("RANK_THUMBNAIL", () => {
	it("maps every rank to its own asset", () => {
		expect(RANK_THUMBNAIL[EnumBossRank.OmegaPlus]).toBe(ASSETS.Ranks.OmegaPlus);
		expect(RANK_THUMBNAIL[EnumBossRank.Omega]).toBe(ASSETS.Ranks.Omega);
		expect(RANK_THUMBNAIL[EnumBossRank.SSS]).toBe(ASSETS.Ranks.SSS);
		expect(RANK_THUMBNAIL[EnumBossRank.SS]).toBe(ASSETS.Ranks.SS);
		expect(RANK_THUMBNAIL[EnumBossRank.S]).toBe(ASSETS.Ranks.S);
		expect(RANK_THUMBNAIL[EnumBossRank.A]).toBe(ASSETS.Ranks.A);
		expect(RANK_THUMBNAIL[EnumBossRank.B]).toBe(ASSETS.Ranks.B);
		expect(RANK_THUMBNAIL[EnumBossRank.C]).toBe(ASSETS.Ranks.C);
		expect(RANK_THUMBNAIL[EnumBossRank.D]).toBe(ASSETS.Ranks.D);
		expect(RANK_THUMBNAIL[EnumBossRank.F]).toBe(ASSETS.Ranks.F);
	});

	it("has exactly one entry per rank, so no rank is missing an image", () => {
		const numericRanks = Object.values(EnumBossRank).filter((value) => typeof value === "number");
		expect(Object.keys(RANK_THUMBNAIL)).toHaveLength(numericRanks.length);
	});
});
