import { resolve } from "node:path";

import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	test: {
		coverage: {
			// Cloudflare's docs list V8 coverage as unsupported in the Workers runtime.
			provider: "istanbul",
			include: ["src/**/*.ts", "scripts/**/*.ts"],
			reporter: ["text", "html"],
			reportsDirectory: ".vitest/coverage",
		},
		projects: [
			{
				// Inline projects inherit the root config, so this plugin must stay out of the root.
				plugins: [
					cloudflareTest(async () => ({
						config: true,
						// Tests delete D1 rows, so they must never reach the deployed database.
						remoteBindings: false,
						miniflare: {
							// Only the tests have this binding. `applyMigrations.ts` reads it to create the D1 tables.
							bindings: { TEST_MIGRATIONS: await readD1Migrations(resolve(import.meta.dirname, "migrations")) },
						},
					})),
				],
				test: {
					name: "worker",
					include: ["test/worker/**/*.test.ts"],
					setupFiles: ["test/worker/applyMigrations.ts"],
					deps: {
						optimizer: {
							// Bundles packages that the Workers runtime cannot load as they are, such as CommonJS ones.
							ssr: { enabled: true, include: ["discord-api-types/v10"] },
						},
					},
				},
			},
			{
				test: {
					name: "node",
					environment: "node",
					include: ["test/node/**/*.test.ts"],
				},
			},
		],
	},
});
