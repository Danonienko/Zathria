import { describe, it, expect, beforeAll } from "vitest";
import { signedInteractionRequest, slashCommandInteraction } from "../../helpers/discord";
import { createDiscordHarness, type DiscordHarness } from "../../helpers/worker";

// /echo: src/Discord/app/Commands/echo.ts

let discord: DiscordHarness;

beforeAll(async () => {
	discord = await createDiscordHarness();
});

describe("/echo command", () => {
	it("echoes back the text option", async () => {
		const request = await signedInteractionRequest(
			slashCommandInteraction("echo", [{ name: "text", type: 3, value: "hello world" }]),
			{ key: discord.key },
		);

		const response = await discord.send(request);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ type: 4, data: { content: "hello world" } });
	});

	it("preserves special characters in the text option", async () => {
		const text = 'quotes "and" <tags> & emoji 🎉';
		const request = await signedInteractionRequest(
			slashCommandInteraction("echo", [{ name: "text", type: 3, value: text }]),
			{ key: discord.key },
		);

		const response = await discord.send(request);

		expect(await response.json()).toEqual({ type: 4, data: { content: text } });
	});
});
