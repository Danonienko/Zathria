import { InteractionResponseType, InteractionType } from "discord-api-types/v10";
import { makeSlashCommand } from "discord-hono";
import { expect, it } from "vite-plus/test";

import { consoleError, interact, runCommand, setupDiscordTests } from "./helpers.ts";

setupDiscordTests();

// Discord sends this check when the Interactions Endpoint URL is saved.
it("answers Discord's endpoint check", async () => {
	const response = await interact({ type: InteractionType.Ping });

	expect(response.status).toBe(200);
	await expect(response.json()).resolves.toEqual({ type: InteractionResponseType.Pong });
});

it("returns 500 for a command that has no handler", async () => {
	const response = await runCommand(makeSlashCommand("unknown", "Has no handler"));

	expect(response.status).toBe(500);
	await expect(response.json()).resolves.toEqual({ message: expect.stringContaining("handler") });
	expect(consoleError).toHaveBeenCalledOnce();
});
