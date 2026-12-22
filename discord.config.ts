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

		production: {
			id: "1575980563058397274",
			publicKey: "fb580b6a494693272d9ed41911bf19e55c65570f4e255b6b4adc8a079542e5d6",
		},
	},
} as const satisfies DiscordConfig;

export default discordConfig;
