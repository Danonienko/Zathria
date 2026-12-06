import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		coverage: {
			provider: "v8",
			include: ["src/**/*.ts", "scripts/**/*.ts"],
			// Generated data (e.g. the emoji map) has no logic worth covering.
			exclude: ["src/**/*.generated.ts"],
			reporter: ["text", "html", "lcov"],
		},
		projects: [
			{
				// Worker code (src/) runs in workerd, so its tests need the Cloudflare pool.
				plugins: [
					cloudflareTest({
						wrangler: { configPath: "./wrangler.jsonc" },
					}),
				],
				test: {
					name: "worker",
					include: ["test/**/*.spec.ts"],
					exclude: ["test/node/**"],
				},
			},
			{
				// scripts/ runs under Node via tsx, so its tests run in a plain Node environment.
				test: {
					name: "node",
					environment: "node",
					include: ["test/node/**/*.spec.ts"],
				},
			},
		],
	},
});
