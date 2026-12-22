import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { testCommandRequestBodyJson } from "discord-hono";
import { afterEach, beforeAll, beforeEach, vi } from "vite-plus/test";

import app from "../../../src/index.ts";

export const HEALTH_URL = "https://example.com/discord/health";
export const INTERACTIONS_URL = "https://example.com/discord/interactions";

const TIMESTAMP = "1700000000";

// Handlers must not reach the Discord API: the bot token bound in tests is the real development one.
export const fetchMock = vi.fn<typeof fetch>();

// Assert on this mock, not on `console.error`: the Workers runtime returns a bound wrapper there, not the spy.
export const consoleError = vi.fn<typeof console.error>();

// Only Discord has the private keys of the real apps, so the tests sign with their own key pair.
let keys: CryptoKeyPair;
let publicKey: string;

/** Creates the signing keys and blocks network requests. Call it once at the top of every Discord test file. */
export function setupDiscordTests() {
	beforeAll(async () => {
		keys = await generateKeys();
		publicKey = Buffer.from((await crypto.subtle.exportKey("raw", keys.publicKey)) as ArrayBuffer).toString("hex");
	});

	beforeEach(() => {
		fetchMock.mockReset();
		fetchMock.mockRejectedValue(new Error("Tests must not make network requests"));
		vi.stubGlobal("fetch", fetchMock);

		consoleError.mockReset();
		vi.spyOn(console, "error").mockImplementation(consoleError);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});
}

export async function generateKeys() {
	return (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as CryptoKeyPair;
}

export async function signedHeaders(body: string, privateKey = keys.privateKey) {
	const signature = await crypto.subtle.sign("Ed25519", privateKey, new TextEncoder().encode(TIMESTAMP + body));

	return {
		"content-type": "application/json",
		"x-signature-ed25519": Buffer.from(signature).toString("hex"),
		"x-signature-timestamp": TIMESTAMP,
	};
}

/** Calls the Worker with the test public key bound in place of the real one. */
export async function post(body: string, headers: Record<string, string>) {
	const ctx = createExecutionContext();
	const response = await app.fetch(
		new Request(INTERACTIONS_URL, { method: "POST", headers, body }),
		{ ...env, DISCORD_APP_PUBLIC_KEY: publicKey } as unknown as Env,
		ctx
	);
	await waitOnExecutionContext(ctx);
	return response;
}

/** Sends a correctly signed interaction to the Worker. */
export async function interact(interaction: object) {
	const body = JSON.stringify(interaction);
	return post(body, await signedHeaders(body));
}

/**
 * Runs a command as if a user had sent it, with `options` as `{ name: value }`.
 *
 * This signs the body itself because `testCommandRequestInit` from discord-hono sends a fake signature.
 */
export async function runCommand(...args: Parameters<typeof testCommandRequestBodyJson>) {
	return interact(testCommandRequestBodyJson(...args));
}
