import { bindings, defineConfig } from "cf/config";

import discordConfig from "./discord.config.ts";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "zathria",
		compatibilityDate: "2026-12-08",
		entrypoint,
		env: {
			DISCORD_BOT_TOKEN: bindings.secret(),
			DISCORD_APP_ID: bindings.text(discordConfig.apps.production.id),
			DISCORD_APP_PUBLIC_KEY: bindings.text(discordConfig.apps.production.publicKey),
		},
		observability: { logs: { enabled: true }, issues: { enabled: true }, traces: { enabled: true } },
	},
});
