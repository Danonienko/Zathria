const INTERACTIONS_URL = "https://example.com/discord/interactions";

// Request type the worker's `fetch` expects (mirrors the `Request<unknown, IncomingRequestCfProperties>` cast in tests).
export type IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

export interface SigningKey {
	privateKey: CryptoKey;
	publicKeyHex: string;
}

function toHex(bytes: Uint8Array): string {
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Generates a real Ed25519 keypair so the worker's signature verification runs for real. */
export async function createSigningKey(): Promise<SigningKey> {
	const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
	const raw = (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer;
	return { privateKey: pair.privateKey, publicKeyHex: toHex(new Uint8Array(raw)) };
}

export interface SignedRequestOptions {
	/** Key used to produce the signature. Defaults to the key the worker is configured with. */
	key: SigningKey;
	timestamp?: string;
	/** Body to sign. Defaults to `body`; set it to a different value to simulate tampering. */
	signedBody?: string;
}

/** Builds a POST to the interactions endpoint, signed the way Discord signs them: sig(timestamp + body). */
export async function signedInteractionRequest(body: unknown, options: SignedRequestOptions): Promise<IncomingRequest> {
	const bodyText = JSON.stringify(body);
	const timestamp = options.timestamp ?? "1700000000";
	const message = new TextEncoder().encode(timestamp + (options.signedBody ?? bodyText));
	const signature = await crypto.subtle.sign({ name: "Ed25519" }, options.key.privateKey, message);

	return new Request<unknown, IncomingRequestCfProperties>(INTERACTIONS_URL, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-signature-ed25519": toHex(new Uint8Array(signature)),
			"x-signature-timestamp": timestamp,
		},
		body: bodyText,
	});
}

/** A POST to the interactions endpoint with no signature headers at all. */
export function unsignedInteractionRequest(body: unknown): IncomingRequest {
	return new Request<unknown, IncomingRequestCfProperties>(INTERACTIONS_URL, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
}

/** Shape of a slash-command interaction payload as Discord sends it (type 2). */
export function slashCommandInteraction(name: string, options?: { name: string; type: number; value: unknown }[]) {
	return {
		type: 2,
		id: "1",
		application_id: "1",
		token: "token",
		version: 1,
		data: {
			id: "1",
			name,
			type: 1,
			options,
		},
	};
}
