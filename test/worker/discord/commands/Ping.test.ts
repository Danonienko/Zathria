import { InteractionResponseType } from "discord-api-types/v10";
import { expect, it } from "vite-plus/test";

import Ping from "#discord/commands/Ping.ts";

import { fetchMock, runCommand, setupDiscordTests } from "../helpers.ts";

setupDiscordTests();

it("replies to /ping", async () => {
	const response = await runCommand(Ping.command);

	expect(response.status).toBe(200);
	await expect(response.json()).resolves.toEqual({
		type: InteractionResponseType.ChannelMessageWithSource,
		data: { content: "Pong! 🏓" },
	});
	expect(fetchMock).not.toHaveBeenCalled();
});
