import { bindings, defineConfig } from "cf/config";

import { discordAppFor } from "./discord.config.ts";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig((ctx) => {
	// `cf dev` runs in "development" mode (the local bot), `cf build` and `cf deploy` in "production" (the production bot).
	const discordApp = discordAppFor(ctx.mode);

	return {
		worker: {
			name: "zathria",
			compatibilityDate: "2026-12-08",
			entrypoint,
			env: {
				DISCORD_APP_TOKEN: bindings.secret(),
				DISCORD_APP_ID: bindings.text(discordApp.id),
				DISCORD_APP_PUBLIC_KEY: bindings.text(discordApp.publicKey),
			},

			observability: { enabled: true, issues: { enabled: true }, traces: { enabled: true }, logs: { enabled: true } },
		},
	};
});
