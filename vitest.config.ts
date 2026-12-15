import { generateKeyPairSync } from "node:crypto";

import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

// A throwaway Ed25519 key pair, so tests can sign Discord interactions that the worker will accept.
// The public key replaces the real DISCORD_APP_PUBLIC_KEY binding; the private key is handed to tests via `inject`.
const discordTestKeys = generateKeyPairSync("ed25519");
const discordTestPublicKeyJwk = discordTestKeys.publicKey.export({ format: "jwk" });
const discordTestPublicKeyHex = Buffer.from(discordTestPublicKeyJwk.x ?? "", "base64url").toString("hex");

export default defineConfig({
	test: {
		projects: [
			{
				plugins: [
					cloudflareTest({
						config: true,
						miniflare: {
							bindings: {
								DISCORD_APP_PUBLIC_KEY: discordTestPublicKeyHex,
								DISCORD_APP_TOKEN: "test-discord-app-token",
							},
						},
					}),
				],
				test: {
					name: "worker",
					include: ["tests/worker/**/*.test.ts"],
					// discord-api-types is CommonJS with relative require() calls that workerd cannot resolve, so pre-bundle it.
					// See https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/#module-resolution
					deps: { optimizer: { ssr: { enabled: true, include: ["discord-api-types/v10"] } } },
					provide: {
						discordTestPrivateKey: discordTestKeys.privateKey.export({ format: "jwk" }),
					},
				},
			},
			{
				test: {
					name: "node",
					include: ["tests/node/**/*.test.ts"],
					environment: "node",
				},
			},
		],
		coverage: {
			// The Workers runtime (workerd) does not support native V8 coverage, so use Istanbul instrumentation.
			// See https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/#coverage
			provider: "istanbul",
			include: ["src/**/*.ts", "scripts/**/*.ts"],
			reporter: ["text", "html", "lcov"],
			reportsDirectory: "./coverage",
		},
	},
});
