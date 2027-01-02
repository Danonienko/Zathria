import { env } from "cloudflare:workers";
import { InteractionResponseType, MessageFlags } from "discord-api-types/v10";
import { testCommandRequestBodyJson } from "discord-hono";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import command from "#discord/features/defender/command.ts";
import { getDefenderData } from "#discord/features/defender/datastore.ts";

import { consoleError, fetchMock, interact, setupDiscordTests } from "../helpers.ts";

const USER_ID = 123;
const TOKEN = "interaction-token";

const ROBLOX_URL = "https://apis.roblox.com";

setupDiscordTests();

/** What the game saves for a player, with only the required fields. `Career` is JSON text, as in the data store. */
function savedData({ career = {}, ...fields }: { career?: object; [field: string]: unknown } = {}) {
	return {
		Level: 5,
		XP: 10.5,
		Career: JSON.stringify({ Personal: { Kills: 7 }, Arsenal: {}, ...career }),
		...fields,
	};
}

function entry(value: unknown, state = "ACTIVE") {
	return Response.json({ path: "path", id: "id", state, value });
}

function isRobloxRequest(input: Parameters<typeof fetch>[0]) {
	return new Request(input).url.startsWith(ROBLOX_URL);
}

/** Answers requests to Roblox with the response that `respond` creates, and accepts every request to Discord. */
function mockRoblox(respond: () => Response) {
	fetchMock.mockImplementation(async (input) => (isRobloxRequest(input) ? respond() : Response.json({})));
}

describe("getDefenderData", () => {
	const SETTINGS = { openCloudKey: "fake-open-cloud-key", universeId: "456", dataStoreName: "Main Data 2" };

	function getData() {
		return getDefenderData(String(USER_ID), SETTINGS);
	}

	it("requests the player's entry with the Open Cloud key", async () => {
		mockRoblox(() => entry(savedData()));
		await getData();

		expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
			`${ROBLOX_URL}/cloud/v2/universes/456/data-stores/Main%20Data%202/entries/123-MAIN`,
			expect.objectContaining({ headers: { "x-api-key": "fake-open-cloud-key" } })
		);
	});

	it("decodes the fields that are saved as JSON text", async () => {
		mockRoblox(() => entry(savedData({ Titles: '["Omega"]' })));

		await expect(getData()).resolves.toEqual({
			Level: 5,
			XP: 10.5,
			Career: { Personal: { Kills: 7 }, Arsenal: {} },
			Titles: ["Omega"],
		});
	});

	it("turns empty tables into objects", async () => {
		mockRoblox(() => entry(savedData({ career: { Arsenal: [] }, Tasks: [], Keybinds: "[]" })));

		await expect(getData()).resolves.toMatchObject({ Career: { Arsenal: {} }, Tasks: {}, Keybinds: {} });
	});

	it("removes fields that are not in the schema", async () => {
		mockRoblox(() => entry(savedData({ AddedLater: true })));

		await expect(getData()).resolves.not.toHaveProperty("AddedLater");
	});

	it.each([
		{ name: "the entry does not exist", respond: () => new Response("Not found", { status: 404 }) },
		{ name: "the entry is deleted", respond: () => entry(null, "DELETED") },
	])("returns null when $name", async ({ respond }) => {
		mockRoblox(respond);

		await expect(getData()).resolves.toBeNull();
	});

	it("throws the status and the body when Roblox returns an error", async () => {
		mockRoblox(() => new Response("<html>Forbidden</html>", { status: 403 }));

		await expect(getData()).rejects.toMatchObject({
			message: expect.stringContaining("403"),
			cause: "<html>Forbidden</html>",
		});
	});

	it.each([
		{ name: "a required field is missing", value: savedData({ Level: undefined }), path: ["value", "Level"] },
		{ name: "a field has invalid JSON text", value: savedData({ Career: "{" }), path: ["value", "Career"] },
		{ name: "a table is a list with items", value: savedData({ Tasks: [1] }), path: ["value", "Tasks"] },
	])("throws when $name", async ({ value, path }) => {
		mockRoblox(() => entry(value));

		await expect(getData()).rejects.toMatchObject({ issues: [expect.objectContaining({ path })] });
	});
});

describe("/defender", () => {
	function defender(options: { ephemeral?: boolean } = {}) {
		return interact({
			...testCommandRequestBodyJson(command.command, { roblox_id: USER_ID, ...options }),
			token: TOKEN,
		});
	}

	/** Checks that the command edited its deferred reply once, and returns the new message. */
	function editedReply() {
		const calls = fetchMock.mock.calls.filter(([input]) => !isRobloxRequest(input));

		expect(calls).toEqual([
			[
				`https://discord.com/api/v10/webhooks/${env.DISCORD_APP_ID}/${TOKEN}/messages/@original`,
				expect.objectContaining({ method: "PATCH" }),
			],
		]);
		return JSON.parse(calls[0]?.[1]?.body as string);
	}

	beforeEach(() => {
		mockRoblox(() => entry(savedData()));
	});

	it.each([
		{ name: "everyone can see by default", options: {}, data: {} },
		{ name: "everyone can see when ephemeral is off", options: { ephemeral: false }, data: {} },
		{
			name: "only the user can see when ephemeral is on",
			options: { ephemeral: true },
			data: { flags: MessageFlags.Ephemeral },
		},
	])("defers with a reply that $name", async ({ options, data }) => {
		const response = await defender(options);

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual({
			type: InteractionResponseType.DeferredChannelMessageWithSource,
			data,
		});
	});

	it("looks up the given player with the settings of the Worker", async () => {
		await defender();

		const [url, init] = fetchMock.mock.calls[0] ?? [];
		const store = encodeURIComponent(env.ROBLOX_DATASTORE_NAME);
		expect(url).toBe(
			`${ROBLOX_URL}/cloud/v2/universes/${env.ROBLOX_UNIVERSE_ID}/data-stores/${store}/entries/${USER_ID}-MAIN`
		);
		// Compared as a boolean, so that a failure does not print the real development key.
		expect(new Headers(init?.headers).get("x-api-key") === env.ROBLOX_OPEN_CLOUD_KEY).toBe(true);
	});

	it("replies when the player has data", async () => {
		await defender();

		expect(editedReply()).toEqual({ content: "Data found" });
		expect(consoleError).not.toHaveBeenCalled();
	});

	it("replies when the player has no data", async () => {
		mockRoblox(() => new Response(null, { status: 404 }));
		await defender();

		expect(editedReply()).toEqual({ content: expect.stringContaining("no defender data") });
		expect(consoleError).not.toHaveBeenCalled();
	});

	it("logs the error and replies with a fixed message when Roblox returns an error", async () => {
		mockRoblox(() => new Response("secret details", { status: 500 }));
		await defender();

		expect(editedReply()).toEqual({
			content: "There was an error querying Roblox data store for the defender data",
		});
		expect(consoleError).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ message: expect.stringContaining("500"), cause: "secret details" })
		);
	});
});
