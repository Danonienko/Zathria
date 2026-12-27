import type { BossName, GameMode, Rank } from "#roblox/schemas/BossResultSchema.ts";

const BASE_URL = "https://zathria-cdn.danonienko.dev";

const RANKS: Record<Rank, string> = {
	"Omega Plus": "omega-plus.png",
	Omega: "omega.png",
	SSS: "sss.png",
	SS: "ss.png",
	S: "s.png",
	A: "a.png",
	B: "b.png",
	C: "c.png",
	D: "d.png",
	F: "f.png",
} as const;

export function getRankImage<T extends Rank>(rank: T): `${typeof BASE_URL}/ranks/${(typeof RANKS)[T]}` {
	return `${BASE_URL}/ranks/${RANKS[rank]}`;
}

/**
 * The main color of each rank image.
 *
 * The Omega ranks are white, but Discord shows `0xffffff` as an embed without a color, so they use the closest value.
 */
const RANK_COLORS: Record<Rank, number> = {
	"Omega Plus": 0xfffffe,
	Omega: 0xfffffe,
	SSS: 0xfbc2ff,
	SS: 0xff4bbe,
	S: 0xffd500,
	A: 0x57ffbc,
	B: 0x4fe6ff,
	C: 0xffa900,
	D: 0xda7651,
	F: 0xb80200,
};

export function getRankColor(rank: Rank): number {
	return RANK_COLORS[rank];
}

/** `undefined` means that the game mode has no image yet. */
const GAME_MODES: Record<GameMode, string | undefined> = {
	Casual: "casual.png",
	Default: "default.png",
	Legacy: "legacy.png",
	Competitive: "competitive.png",
	"DEMONHUNTERS MUST DIE": "dmd.png",
	"Hyperstyle Glory": "hyperstyle-glory.png",
	"Rush Hour": "rush-hour.png",
	"Combo Mad Catharsis": "cmc.png",
	Custom: "custom.png",
	Elysium: undefined,
	ULTRADEFENSE: "ultradefense.png",
};

export function getGameModeImage(mode: GameMode): string | undefined {
	const file = GAME_MODES[mode];
	return file && `${BASE_URL}/modes/${file}`;
}

const BOSSES: Record<BossName, string> = {
	"Insert Tool Noob": "insert-tool-noob.png",
	"Crazy Robloxian": "crazy-robloxian.png",
	Extremis: "extremis.png",
	"Giant Armored Noob": "giant-armored-noob.png",
	"Aerial Nightmare": "aerial-nightmare.png",
	"N.D.B.D. Captain": "ndbd-captain.png",
	"NX-1024": "nx-1024.png",
	"NF-2401": "nf-2401.png",
	"Viper Squadron": "viper-squadron.png",
	"Sir Kadee": "sir-kadee.png",
} as const;

export function getBossImage<T extends BossName>(boss: T): `${typeof BASE_URL}/bosses/${(typeof BOSSES)[T]}` {
	return `${BASE_URL}/bosses/${BOSSES[boss]}`;
}

const BRANDING = {
	"Discord Logo": "2023-discord-logo.png",
} as const satisfies Record<string, string>;

export function getBrandingImage<T extends keyof typeof BRANDING>(
	branding: T
): `${typeof BASE_URL}/branding/${(typeof BRANDING)[T]}` {
	return `${BASE_URL}/branding/${BRANDING[branding]}`;
}
