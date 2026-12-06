// Images served from the Worker's static assets directory (public/).
const ASSET_BASE_URL = "https://zathria.danonienko.workers.dev";

export const ASSETS = {
	botAvatar: `${ASSET_BASE_URL}/Zathria_2023.png`,
	bossIcon: `${ASSET_BASE_URL}/NPC-Kadee.png`,
	modeImage: `${ASSET_BASE_URL}/ModeButton_Legacy2.png`,
	rankThumbnail: `${ASSET_BASE_URL}/DTSSSSRank.png`,
	footerIcon: `${ASSET_BASE_URL}/2023DiscordLogo.png`,
} as const;
