import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [cloudflare()],
	fmt: {
		useTabs: true,
		semi: true,
		singleQuote: false,
		jsdoc: true,
		trailingComma: "es5",
		sortImports: true,
		printWidth: 120,
	},
	lint: {
		options: { typeAware: true, typeCheck: true },
		rules: {
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["discord-api-types", "discord-api-types/**", "!discord-api-types/v10"],
							message:
								'Import from "discord-api-types/v10" only. It is the one entry point pre-bundled for the Workers test runtime (see vitest.config.ts).',
						},
					],
				},
			],
		},
	},
	server: {
		allowedHosts: ["zathria.danonienko.dev"],
	},
});
