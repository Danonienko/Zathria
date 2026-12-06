// Images served from the Worker's static assets directory (public/).
const ASSET_BASE_URL = "https://zathria.danonienko.workers.dev";

export const ASSETS = {
	Ranks: {
		OmegaPlus: `${ASSET_BASE_URL}/ranks/OmegaPlus.png`,
		Omega: `${ASSET_BASE_URL}/ranks/Omega.png`,
		SSS: `${ASSET_BASE_URL}/ranks/SSS.png`,
		SS: `${ASSET_BASE_URL}/ranks/SS.png`,
		S: `${ASSET_BASE_URL}/ranks/S.png`,
		A: `${ASSET_BASE_URL}/ranks/A.png`,
		B: `${ASSET_BASE_URL}/ranks/B.png`,
		C: `${ASSET_BASE_URL}/ranks/C.png`,
		D: `${ASSET_BASE_URL}/ranks/D.png`,
		F: `${ASSET_BASE_URL}/ranks/F.png`,
	},
	Bosses: {
		SirKadee: `${ASSET_BASE_URL}/bosses/SirKadee.png`,
	},
	Weapons: {},
	Modes: {
		Legacy: `${ASSET_BASE_URL}/modes/Legacy.png`,
	},
	Misc: {
		BotAvatar: `${ASSET_BASE_URL}/misc/Zathria2023.png`,
		FooterIcon: `${ASSET_BASE_URL}/misc/2023DiscordLogo.png`,
	},
} as const;
