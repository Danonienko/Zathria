import { ASSETS } from "./assets";

export enum EnumBossRank {
	OmegaPlus = 1,
	Omega,
	SSS,
	SS,
	S,
	A,
	B,
	C,
	D,
	F,
}

export const RANK_THUMBNAIL: Record<EnumBossRank, string> = {
	[EnumBossRank.OmegaPlus]: ASSETS.Ranks.OmegaPlus,
	[EnumBossRank.Omega]: ASSETS.Ranks.Omega,
	[EnumBossRank.SSS]: ASSETS.Ranks.SSS,
	[EnumBossRank.SS]: ASSETS.Ranks.SS,
	[EnumBossRank.S]: ASSETS.Ranks.S,
	[EnumBossRank.A]: ASSETS.Ranks.A,
	[EnumBossRank.B]: ASSETS.Ranks.B,
	[EnumBossRank.C]: ASSETS.Ranks.C,
	[EnumBossRank.D]: ASSETS.Ranks.D,
	[EnumBossRank.F]: ASSETS.Ranks.F,
};
