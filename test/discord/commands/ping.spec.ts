import { describe, it, expect, beforeAll } from "vitest";
import { signedInteractionRequest, slashCommandInteraction } from "../../helpers/discord";
import { createDiscordHarness, type DiscordHarness } from "../../helpers/worker";

// /ping: src/Discord/app/Commands/ping.ts

let discord: DiscordHarness;

beforeAll(async () => {
	discord = await createDiscordHarness();
});

describe("/ping command", () => {
	it("replies with Pong!", async () => {
		const request = await signedInteractionRequest(slashCommandInteraction("ping"), { key: discord.key });

		const response = await discord.send(request);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ type: 4, data: { content: "Pong!" } });
	});
});
