import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import worker from "../../src/index";
import { createSigningKey, type IncomingRequest, type SigningKey } from "./discord";

export interface DiscordHarness {
	/** Keypair whose public half is configured as DISCORD_APP_PUBLIC_KEY for this harness. */
	key: SigningKey;
	/** Sends a request through the worker's default export, using the harness env unless one is given. */
	send: (request: IncomingRequest, testEnv?: Env) => Promise<Response>;
}

/**
 * Creates a worker dispatcher whose env carries a real Ed25519 public key, so requests signed
 * with `key` pass verification. Call it from `beforeAll`.
 */
export async function createDiscordHarness(): Promise<DiscordHarness> {
	const key = await createSigningKey();
	// The test env has no Discord secrets, so inject the public half of our test keypair.
	const harnessEnv: Env = { ...env, DISCORD_APP_PUBLIC_KEY: key.publicKeyHex };

	async function send(request: IncomingRequest, testEnv: Env = harnessEnv): Promise<Response> {
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, testEnv, ctx);
		await waitOnExecutionContext(ctx);
		return response;
	}

	return { key, send };
}
