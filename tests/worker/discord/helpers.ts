import { exports } from "cloudflare:workers";
import { inject } from "vite-plus/test";

declare module "vitest" {
	export interface ProvidedContext {
		/** Private half of the Ed25519 key pair whose public half is bound as `DISCORD_APP_PUBLIC_KEY` in tests. */
		discordTestPrivateKey: JsonWebKey;
	}
}

export const INTERACTIONS_URL = "https://zathria.test/discord/interactions";

let signingKey: Promise<CryptoKey> | undefined;

function getSigningKey() {
	signingKey ??= crypto.subtle.importKey("jwk", inject("discordTestPrivateKey"), { name: "Ed25519" }, false, ["sign"]);
	return signingKey;
}

function toHex(buffer: ArrayBuffer) {
	return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Builds a POST request to the interactions endpoint, signed the way Discord signs it. */
export async function signedInteractionRequest(interaction: unknown) {
	const body = JSON.stringify(interaction);
	const timestamp = Math.floor(Date.now() / 1000).toString();
	const signature = await crypto.subtle.sign(
		{ name: "Ed25519" },
		await getSigningKey(),
		new TextEncoder().encode(timestamp + body)
	);

	return new Request(INTERACTIONS_URL, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-signature-ed25519": toHex(signature),
			"x-signature-timestamp": timestamp,
		},
		body,
	});
}

/** Signs an interaction and sends it through the worker's fetch handler. */
export async function sendInteraction(interaction: unknown) {
	return exports.default.fetch(await signedInteractionRequest(interaction));
}
