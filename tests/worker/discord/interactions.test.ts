import { exports } from "cloudflare:workers";
import { InteractionResponseType, InteractionType } from "discord-api-types/v10";
import { describe, expect, it, vi } from "vite-plus/test";

import Discord from "#discord/app/index.ts";

import { INTERACTIONS_URL, sendInteraction, signedInteractionRequest } from "./helpers.ts";

describe("POST /discord/interactions", () => {
	it("answers Discord's PING with a PONG", async () => {
		const res = await sendInteraction({ type: InteractionType.Ping });

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ type: InteractionResponseType.Pong });
	});

	it("rejects a request without a signature", async () => {
		const res = await exports.default.fetch(
			new Request(INTERACTIONS_URL, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ type: InteractionType.Ping }),
			})
		);

		expect(res.status).toBe(401);
	});

	it("rejects a request whose body was changed after signing", async () => {
		const signed = await signedInteractionRequest({ type: InteractionType.Ping });
		const tampered = new Request(INTERACTIONS_URL, {
			method: "POST",
			headers: signed.headers,
			body: JSON.stringify({ type: InteractionType.Ping, tampered: true }),
		});

		const res = await exports.default.fetch(tampered);

		expect(res.status).toBe(401);
	});

	it("returns 500 with the error message for a command that is not registered", async () => {
		const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

		const res = await sendInteraction({
			type: InteractionType.ApplicationCommand,
			data: { id: "0", name: "does-not-exist", type: 1 },
		});

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ error: expect.stringContaining("handler") });
		expect(consoleError).toHaveBeenCalledOnce();
		consoleError.mockRestore();
	});

	it("returns 500 with the thrown value as text when it is not an Error", async () => {
		const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
		const discordFetch = vi.spyOn(Discord, "fetch").mockRejectedValue("not an Error");

		const res = await sendInteraction({ type: InteractionType.Ping });

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ error: "not an Error" });
		expect(consoleError).toHaveBeenCalledWith("not an Error");
		discordFetch.mockRestore();
		consoleError.mockRestore();
	});
});

describe("GET /discord/interactions", () => {
	it("is not routed", async () => {
		const res = await exports.default.fetch(INTERACTIONS_URL);

		expect(res.status).toBe(404);
	});
});
