import { bindings, defineConfig } from "cf/config";

import discordConfig, { type DiscordApp } from "./discord.config.ts";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig((context) => {
	const app: DiscordApp | undefined =
		discordConfig.apps[context.mode as keyof typeof discordConfig.apps] ?? discordConfig.apps.development;

	const isStaging = context.mode === "staging";

	return {
		worker: {
			name: isStaging ? "zathria-staging" : "zathria",
			compatibilityDate: "2026-12-08",
			entrypoint,
			env: {
				DISCORD_BOT_TOKEN: bindings.secret(),
				DISCORD_APP_ID: bindings.text(app.id),
				DISCORD_APP_PUBLIC_KEY: bindings.text(app.publicKey),
				ROBLOX_API_KEY: bindings.secret(),
				ROBLOX_OPEN_CLOUD_KEY: bindings.secret(),
				ROBLOX_UNIVERSE_ID: bindings.text("2640653293"),
				ROBLOX_DATASTORE_NAME: bindings.text("Main Data 2"),
				DATABASE: bindings.d1(
					isStaging
						? { name: "zathria-staging", id: "60448275-1157-45c9-9187-ee9b2879fb1a" }
						: { name: "zathria", id: "f7fd6e61-8314-416d-82cd-07f1376362a0" }
				),
			},
			observability: { logs: { enabled: true }, issues: { enabled: true }, traces: { enabled: true } },
			domains: [isStaging ? "zathria-staging.danonienko.dev" : "zathria.danonienko.dev"],
			workersDev: false,
			previewUrls: false,
		},
	};
});
