import { env, exports } from "cloudflare:workers";
import { InteractionType } from "discord-api-types/v10";
import { testCommandRequestBodyJson } from "discord-hono";
import { expect, it } from "vite-plus/test";

import Ping from "#discord/features/Ping.ts";

import discordConfig from "../../../discord.config.ts";
import { generateKeys, INTERACTIONS_URL, post, setupDiscordTests, signedHeaders } from "./helpers.ts";

const body = JSON.stringify({ type: InteractionType.Ping });

setupDiscordTests();

it("binds the development app outside production", () => {
	expect(env.DISCORD_APP_ID).toBe(discordConfig.apps.development.id);
	expect(env.DISCORD_APP_PUBLIC_KEY).toBe(discordConfig.apps.development.publicKey);
});

it("rejects an unsigned request", async () => {
	const response = await post(body, { "content-type": "application/json" });

	expect(response.status).toBe(401);
});

it("rejects a request signed with another app's key", async () => {
	const other = await generateKeys();
	const response = await post(body, await signedHeaders(body, other.privateKey));

	expect(response.status).toBe(401);
});

it("rejects a body that was changed after signing", async () => {
	const changedBody = JSON.stringify(testCommandRequestBodyJson(Ping.command));
	const response = await post(changedBody, await signedHeaders(body));

	expect(response.status).toBe(401);
});

it("rejects a timestamp that was changed after signing", async () => {
	const headers = await signedHeaders(body);
	const response = await post(body, { ...headers, "x-signature-timestamp": "1700000001" });

	expect(response.status).toBe(401);
});

it("verifies against the public key bound in the Worker's config", async () => {
	const response = await exports.default.fetch(
		new Request(INTERACTIONS_URL, { method: "POST", headers: await signedHeaders(body), body })
	);

	expect(response.status).toBe(401);
});
