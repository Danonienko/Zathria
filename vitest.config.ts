import { cloudflareTest } from "@cloudflare/vitest-plugin";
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
				plugins: [cloudflareTest({ config: true })],
				test: {
					name: "worker",
					include: ["test/worker/**/*.test.ts"],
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
