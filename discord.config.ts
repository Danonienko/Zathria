export interface DiscordApp {
	readonly id: string;
	readonly publicKey: string;
}

export interface DiscordConfig {
	readonly apps: Record<string, DiscordApp>;
}

const discordConfig = {
	apps: {
		development: {
			id: "1576003864140845166",
			publicKey: "1b9725108e9cded46e10520468a020c84c77e8e425d8848dfc57c95ceb51cacf",
		},

		staging: {
			id: "1586416231844417648",
			publicKey: "dcba9734732b1be3e0cdefc25063abc1e2259c98f72acd42708887a9005520d3",
		},

		production: {
			id: "1575980563058397274",
			publicKey: "fb580b6a494693272d9ed41911bf19e55c65570f4e255b6b4adc8a079542e5d6",
		},
	},
} as const satisfies DiscordConfig;

export default discordConfig;
