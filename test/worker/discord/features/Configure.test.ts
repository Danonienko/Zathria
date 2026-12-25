import { env } from "cloudflare:workers";
import { ComponentType, InteractionResponseType, InteractionType, MessageFlags } from "discord-api-types/v10";
import { testCommandRequestBodyJson } from "discord-hono";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import Configure from "#discord/features/Configure/Command.ts";
import ConfigPanel from "#discord/features/Configure/ConfigPanel.ts";
import { getBossResultsChannelId, setBossResultsChannel } from "#discord/features/Configure/Database.ts";

import { consoleError, fetchMock, interact, setupDiscordTests } from "../helpers.ts";

const GUILD = "123";
const CHANNEL = "456";
const OTHER_CHANNEL = "789";
const TOKEN = "interaction-token";

const PANEL_FLAGS = MessageFlags.Ephemeral | MessageFlags.IsComponentsV2;

const [bossResultsChannel] = ConfigPanel;

setupDiscordTests();

beforeEach(async () => {
	await env.DATABASE.prepare("DELETE FROM guild_config").run();
});

/** Matches the components of a config panel whose channel select shows `channelId`, or nothing. */
function panelShowing(channelId?: string) {
	const select = expect.objectContaining({
		type: ComponentType.ChannelSelect,
		default_values: channelId ? [{ id: channelId, type: "channel" }] : [],
	});

	return [
		expect.objectContaining({
			type: ComponentType.Container,
			components: expect.arrayContaining([{ type: ComponentType.ActionRow, components: [select] }]),
		}),
	];
}

function breakDatabase() {
	const error = new Error("D1_ERROR: test");
	vi.spyOn(env.DATABASE, "prepare").mockImplementation(() => {
		throw error;
	});
	return error;
}

describe("/configure", () => {
	beforeEach(() => {
		fetchMock.mockImplementation(async () => Response.json({}));
	});

	function configure(guild_id?: string) {
		return interact({ ...testCommandRequestBodyJson(Configure.command), token: TOKEN, guild_id });
	}

	/** Checks that the command edited its deferred reply, and returns the new message. */
	function editedReply() {
		expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
			`https://discord.com/api/v10/webhooks/${env.DISCORD_APP_ID}/${TOKEN}/messages/@original`,
			expect.objectContaining({ method: "PATCH" })
		);
		return JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
	}

	it("defers with a reply that only the user can see", async () => {
		const response = await configure(GUILD);

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual({
			type: InteractionResponseType.DeferredChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral },
		});
	});

	it("shows an empty panel when the server has no config", async () => {
		await setBossResultsChannel(env.DATABASE, "another-guild", CHANNEL);
		await configure(GUILD);

		expect(editedReply()).toEqual({ flags: PANEL_FLAGS, components: panelShowing() });
	});

	it("shows the saved channel", async () => {
		await setBossResultsChannel(env.DATABASE, GUILD, CHANNEL);
		await configure(GUILD);

		expect(editedReply()).toEqual({ flags: PANEL_FLAGS, components: panelShowing(CHANNEL) });
	});

	it("asks to be run in a server", async () => {
		await configure();

		expect(editedReply()).toEqual({ flags: MessageFlags.Ephemeral, content: "Run this command in a server" });
	});

	it("reports an error when the config cannot be read", async () => {
		const error = breakDatabase();
		await configure(GUILD);

		expect(editedReply()).toEqual({
			flags: MessageFlags.Ephemeral,
			content: expect.stringContaining("error retrieving config"),
		});
		expect(consoleError).toHaveBeenCalledExactlyOnceWith(error);
	});
});

describe("boss results channel select", () => {
	function selectChannels(values: string[], guild_id?: string) {
		const { custom_id } = bossResultsChannel.component.toJSON();

		return interact({
			type: InteractionType.MessageComponent,
			token: TOKEN,
			guild_id,
			data: { component_type: ComponentType.ChannelSelect, custom_id, values },
		});
	}

	it("saves the channel and edits the panel", async () => {
		const response = await selectChannels([CHANNEL], GUILD);

		await expect(response.json()).resolves.toEqual({
			type: InteractionResponseType.UpdateMessage,
			data: { flags: PANEL_FLAGS, components: panelShowing(CHANNEL) },
		});
		await expect(getBossResultsChannelId(env.DATABASE, GUILD)).resolves.toBe(CHANNEL);
	});

	it("replaces the saved channel of that server only", async () => {
		await setBossResultsChannel(env.DATABASE, GUILD, CHANNEL);
		await setBossResultsChannel(env.DATABASE, "another-guild", CHANNEL);
		await selectChannels([OTHER_CHANNEL], GUILD);

		await expect(getBossResultsChannelId(env.DATABASE, GUILD)).resolves.toBe(OTHER_CHANNEL);
		await expect(getBossResultsChannelId(env.DATABASE, "another-guild")).resolves.toBe(CHANNEL);
	});

	it.each([
		{ name: "no channel is picked", values: [], guild: GUILD },
		{ name: "it is used outside a server", values: [CHANNEL], guild: undefined },
	])("replies with a new message when $name", async ({ values, guild }) => {
		const response = await selectChannels(values, guild);

		await expect(response.json()).resolves.toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: "Pick a channel in a server" },
		});
	});

	it("replies with a new message when the channel cannot be saved", async () => {
		const error = breakDatabase();
		const response = await selectChannels([CHANNEL], GUILD);

		await expect(response.json()).resolves.toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: expect.stringContaining("error saving the channel") },
		});
		expect(consoleError).toHaveBeenCalledExactlyOnceWith(error);
	});
});
