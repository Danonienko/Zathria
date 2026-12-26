import type { GameMode, Rank } from "#roblox/schemas/BossResultSchema.ts";

const BASE_URL = "https://zathria.danonienko.workers.dev/images";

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

const MODES: Record<GameMode, string> = {
	Casual: "casual.png",
	Normal: "normal.png",
	Legacy: "legacy.png",
	Competitive: "competitive.png",
	DMD: "dmd.png",
	"Hyperstyle Glory": "hyperstyle-glory.png",
	"Rush Hour": "rush-hour.png",
	CMC: "cmc.png",
	Custom: "custom.png",
} as const;

export function getModeImage<T extends GameMode>(mode: T): `${typeof BASE_URL}/modes/${(typeof MODES)[T]}` {
	return `${BASE_URL}/modes/${MODES[mode]}`;
}

const BOSSES = {
	ITN: "insert-tool-noob.png",
	CrazyRobloxian: "crazy-robloxian.png",
	Extremis: "extremis.png",
	GAN: "giant-armored-noob.png",
	AerialNightmare: "aerial-nightmare.png",
	NDBD: "ndbd-captain.png",
	NX1024: "nx-1024.png",
	NF2401: "nf-2401.png",
	ViperSquadron: "viper-squadron.png",
	SirKadee: "sir-kadee.png",
} as const satisfies Record<string, string>;

export function getBossImage(boss: keyof typeof BOSSES): string {
	const file = BOSSES[boss];
	return file && `${BASE_URL}/bosses/${file}`;
}

const BRANDING = {
	DiscordLogo: "2023-discord-logo.png",
} as const satisfies Record<string, string>;

export function getBrandingImage(branding: keyof typeof BRANDING): string {
	const file = BRANDING[branding];
	return file && `${BASE_URL}/branding/${file}`;
}
