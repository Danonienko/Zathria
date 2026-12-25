import { bindings, defineConfig } from "cf/config";

import discordConfig, { type DiscordApp } from "./discord.config.ts";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig((context) => {
	const app: DiscordApp | undefined =
		discordConfig.apps[context.mode as keyof typeof discordConfig.apps] ?? discordConfig.apps.development;

	return {
		worker: {
			name: "zathria",
			compatibilityDate: "2026-12-08",
			entrypoint,
			env: {
				DISCORD_BOT_TOKEN: bindings.secret(),
				DISCORD_APP_ID: bindings.text(app.id),
				DISCORD_APP_PUBLIC_KEY: bindings.text(app.publicKey),
				DATABASE: bindings.d1({ name: "zathria", id: "f7fd6e61-8314-416d-82cd-07f1376362a0" }),
			},
			observability: { logs: { enabled: true }, issues: { enabled: true }, traces: { enabled: true } },
		},
	};
});
