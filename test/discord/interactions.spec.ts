import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import {
	createSigningKey,
	signedInteractionRequest,
	unsignedInteractionRequest,
	slashCommandInteraction,
} from "../helpers/discord";
import { createDiscordHarness, type DiscordHarness } from "../helpers/worker";

// Covers the POST /discord/interactions entry point itself: signature checks and
// interaction-type dispatch. Command behaviour lives in test/discord/commands/.

let discord: DiscordHarness;

beforeAll(async () => {
	discord = await createDiscordHarness();
});

describe("POST /discord/interactions: signature verification", () => {
	it("rejects a request signed with a different key", async () => {
		const attacker = await createSigningKey();
		const request = await signedInteractionRequest({ type: 1 }, { key: attacker });

		const response = await discord.send(request);

		expect(response.status).toBe(401);
	});

	it("rejects a request with no signature headers", async () => {
		const response = await discord.send(unsignedInteractionRequest({ type: 1 }));

		expect(response.status).toBe(401);
	});

	it("rejects a request whose body changed after signing", async () => {
		const request = await signedInteractionRequest(slashCommandInteraction("ping"), {
			key: discord.key,
			signedBody: JSON.stringify(slashCommandInteraction("echo")),
		});

		const response = await discord.send(request);

		expect(response.status).toBe(401);
	});

	it("rejects a request whose timestamp does not match the signed one", async () => {
		const signed = await signedInteractionRequest({ type: 1 }, { key: discord.key, timestamp: "1700000000" });
		const tampered = new Request<unknown, IncomingRequestCfProperties>(signed.url, {
			method: "POST",
			headers: { ...Object.fromEntries(signed.headers), "x-signature-timestamp": "1700000001" },
			body: await signed.text(),
		});

		const response = await discord.send(tampered);

		expect(response.status).toBe(401);
	});

	it("returns 500 when DISCORD_APP_PUBLIC_KEY is not configured", async () => {
		const request = await signedInteractionRequest({ type: 1 }, { key: discord.key });
		const unconfigured = { ...env, DISCORD_APP_PUBLIC_KEY: undefined } as unknown as Env;

		const response = await discord.send(request, unconfigured);

		expect(response.status).toBe(500);
	});
});

describe("POST /discord/interactions: interaction types", () => {
	it("answers a PING (type 1) with a PONG", async () => {
		const request = await signedInteractionRequest({ type: 1 }, { key: discord.key });

		const response = await discord.send(request);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ type: 1 });
	});

	it("rejects an unknown interaction type with 400", async () => {
		const request = await signedInteractionRequest({ type: 99 }, { key: discord.key });

		const response = await discord.send(request);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "Unknown Type" });
	});

	it("returns 500 for a command that has no registered handler", async () => {
		const request = await signedInteractionRequest(slashCommandInteraction("does-not-exist"), { key: discord.key });

		const response = await discord.send(request);

		expect(response.status).toBe(500);
	});
});
