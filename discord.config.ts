/**
 * The non-secret Discord constants: one Discord App per mode, and the server that commands are registered in for
 * testing. Each app's token is the `DISCORD_APP_TOKEN` secret, kept in `.env.local` (development) and `.env.production`
 * (production).
 */

export interface DiscordApp {
	id: string;
	publicKey: string;
}

export const DISCORD_APPS = {
	/** The local development bot, used by `cf dev` and the tests. */
	development: {
		id: "1576003864140845166",
		publicKey: "1b9725108e9cded46e10520468a020c84c77e8e425d8848dfc57c95ceb51cacf",
	},
	/** The production bot, used by `cf build` and `cf deploy`. */
	production: {
		id: "1575980563058397274",
		publicKey: "fb580b6a494693272d9ed41911bf19e55c65570f4e255b6b4adc8a079542e5d6",
	},
} satisfies Record<string, DiscordApp>;

export type DiscordAppMode = keyof typeof DISCORD_APPS;

export const DISCORD_APP_TEST_SERVER_ID = "1468676752912945186";

/**
 * The Discord App for a `cf` mode (`ctx.mode` in `cloudflare.config.ts`): the production app for `"production"`, the
 * development app for `"development"`, `"test"` (Vitest) and `undefined` (tools that set no mode, such as `cf workers
 * types`).
 *
 * Throws on any other mode, so a mistyped `--mode` never deploys with the wrong app.
 */
export function discordAppFor(mode: string | undefined): DiscordApp {
	switch (mode) {
		case "production":
			return DISCORD_APPS.production;
		case "development":
		case "test":
		case undefined:
			return DISCORD_APPS.development;
		default:
			throw new Error(`No Discord App for mode "${mode}". Use "development" or "production".`);
	}
}
