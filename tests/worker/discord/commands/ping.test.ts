import { InteractionResponseType } from "discord-api-types/v10";
import { testCommandRequestBodyJson } from "discord-hono";
import { describe, expect, it } from "vite-plus/test";

import Ping from "#discord/app/commands/ping.ts";

import { sendInteraction } from "../helpers.ts";

describe("/ping", () => {
	it("is registered as a slash command named ping", () => {
		expect(Ping.command.toJSON()).toMatchObject({ name: "ping", description: "Replies with Pong!" });
	});

	it("replies with Pong!", async () => {
		const res = await sendInteraction(testCommandRequestBodyJson(Ping.command));

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { content: "Pong! 🏓" },
		});
	});
});
