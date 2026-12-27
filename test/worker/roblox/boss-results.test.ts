import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { setBossResultsChannel } from "#discord/features/Configure/Database.ts";
import { getBrandingImage } from "#roblox/routes/boss-results/GameData.ts";
import type { BossResults } from "#roblox/schemas/BossResultSchema.ts";

import app from "../../../src/index.ts";
import { breakDatabase, consoleError, fetchMock, setupMocks } from "../helpers.ts";

const BOSS_RESULTS_URL = "https://example.com/roblox/boss-results";
const BOT_TOKEN = "test-token";
const API_KEY = "test-api-key";

const RESULTS: BossResults = {
	BossName: "Extremis",
	GameMode: "Default",
	Rank: "Omega Plus",
	Score: 98765,
	Time: "12:34",
	Casualties: 1,
	TotalDamageDealt: 50000,
	PeakDPS: 1200,
	TeamComposition: [
		{
			ID: "1",
			Name: "Player",
			Contribution: 1,
			Damage: 50000,
			Healing: 0,
			Casualties: 1,
			Cash: 500,
			XP: 250,
			Loadout: ["Sword"],
		},
	],
	Bonuses: ["Test Bonus"],
	Penalties: [],
	GameVersion: "1.0.0",
	PlaceVersion: 1,
};

setupMocks();

beforeEach(async () => {
	await env.DATABASE.prepare("DELETE FROM guild_config").run();
	fetchMock.mockImplementation(async () => Response.json({}));
});

/**
 * Calls the Worker with a fake bot token and API key bound in place of the real ones.
 *
 * Sends the right API key by default. Set `authorization` to `null` to leave the header out.
 */
async function post(
	body: string,
	{
		contentType = "application/json",
		authorization = `Bearer ${API_KEY}`,
	}: { contentType?: string; authorization?: string | null } = {}
) {
	const headers = new Headers({ "content-type": contentType });
	if (authorization !== null) headers.set("authorization", authorization);

	return app.fetch(
		new Request(BOSS_RESULTS_URL, { method: "POST", headers, body }),
		{ ...env, DISCORD_BOT_TOKEN: BOT_TOKEN, ROBLOX_API_KEY: API_KEY },
		createExecutionContext()
	);
}

function messagesUrl(channelId: string) {
	return `https://discord.com/api/v10/channels/${channelId}/messages`;
}

/** Returns the embed of the first message sent to Discord. */
async function sentEmbed() {
	const body = fetchMock.mock.calls[0]?.[1]?.body;
	const { embeds } = await new Response(body).json<{ embeds: Record<string, unknown>[] }>();
	return embeds[0];
}

describe("sending to Discord", () => {
	it("sends the results to the channel of every server", async () => {
		await setBossResultsChannel(env.DATABASE, "guild-1", "101");
		await setBossResultsChannel(env.DATABASE, "guild-2", "102");
		const response = await post(JSON.stringify(RESULTS));

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual({ message: expect.any(String), sent: 2, failed: 0 });

		expect(fetchMock).toHaveBeenCalledTimes(2);
		for (const channelId of ["101", "102"]) {
			expect(fetchMock).toHaveBeenCalledWith(
				messagesUrl(channelId),
				expect.objectContaining({
					method: "POST",
					headers: expect.objectContaining({ Authorization: `Bot ${BOT_TOKEN}` }),
				})
			);
		}
	});

	it("includes the results in the message", async () => {
		await setBossResultsChannel(env.DATABASE, "guild-1", "101");
		await post(JSON.stringify(RESULTS));

		// Checks the whole body, so that it does not matter which part of the message has the values.
		const message = fetchMock.mock.calls[0]?.[1]?.body;
		expect(message).toContain(RESULTS.BossName);
		// The message shows the rank only as an image and a color.
		expect(message).toContain("/ranks/omega-plus.png");
		expect(message).toContain(`"color":${0xfffffe}`);
		expect(message).toContain("/modes/default.png");
	});

	it.each([
		{ Bonuses: [], Penalties: ["Test Penalty"], values: ["None", "Test Penalty"] },
		{ Bonuses: ["Test Bonus"], Penalties: [], values: ["Test Bonus", "None"] },
	])("shows $values for the bonuses and penalties", async ({ Bonuses, Penalties, values }) => {
		await setBossResultsChannel(env.DATABASE, "guild-1", "101");
		await post(JSON.stringify({ ...RESULTS, Bonuses, Penalties }));

		expect(await sentEmbed()).toHaveProperty("fields", [
			expect.objectContaining({ name: "Bonuses", value: values[0] }),
			expect.objectContaining({ name: "Penalties", value: values[1] }),
		]);
	});

	it("leaves out the image of a game mode that has none", async () => {
		await setBossResultsChannel(env.DATABASE, "guild-1", "101");
		await post(JSON.stringify({ ...RESULTS, GameMode: "Elysium" }));

		const embed = await sentEmbed();
		expect(embed).toHaveProperty("thumbnail");
		expect(embed).not.toHaveProperty("image");
	});

	it("sends nothing when no server has a channel", async () => {
		await env.DATABASE.prepare("INSERT INTO guild_config (guild_id) VALUES ('guild-1')").run();
		const response = await post(JSON.stringify(RESULTS));

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual({ message: expect.any(String), sent: 0, failed: 0 });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("counts and logs failed channels without stopping the others", async () => {
		const networkError = new Error("Network error");
		await setBossResultsChannel(env.DATABASE, "guild-1", "101");
		await setBossResultsChannel(env.DATABASE, "guild-2", "102");
		await setBossResultsChannel(env.DATABASE, "guild-3", "103");
		fetchMock.mockImplementation(async (url) => {
			if (url === messagesUrl("101")) return new Response("Missing Access", { status: 403 });
			if (url === messagesUrl("102")) throw networkError;
			return Response.json({});
		});
		const response = await post(JSON.stringify(RESULTS));

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual({ message: expect.any(String), sent: 1, failed: 2 });

		expect(consoleError).toHaveBeenCalledTimes(2);
		expect(consoleError).toHaveBeenCalledWith("101", 403, "Missing Access");
		expect(consoleError).toHaveBeenCalledWith("102", networkError);
	});

	it("returns 500 without the database error when the channels cannot be read", async () => {
		const error = breakDatabase();
		const response = await post(JSON.stringify(RESULTS));

		expect(response.status).toBe(500);
		await expect(response.json()).resolves.toEqual({ message: "Error querying database" });
		expect(consoleError).toHaveBeenCalledExactlyOnceWith(error);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

it("returns the CDN URL of a branding image", () => {
	expect(getBrandingImage("Discord Logo")).toBe("https://zathria-cdn.danonienko.dev/branding/2023-discord-logo.png");
});

describe("rejecting a request", () => {
	beforeEach(async () => {
		await setBossResultsChannel(env.DATABASE, "guild-1", "101");
	});

	it("returns 422 with the path of every invalid field", async () => {
		const [player] = RESULTS.TeamComposition;
		const response = await post(
			JSON.stringify({ ...RESULTS, Rank: "S+", Score: "high", TeamComposition: [{ ...player, Loadout: undefined }] })
		);

		expect(response.status).toBe(422);
		await expect(response.json()).resolves.toEqual({
			message: "Validation failed",
			issues: [
				{ path: "Rank", message: expect.any(String) },
				{ path: "Score", message: expect.any(String) },
				{ path: "TeamComposition.0.Loadout", message: expect.any(String) },
			],
		});
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it.each([
		{ name: "malformed JSON", status: 400, body: "{", contentType: "application/json" },
		{ name: "another content type", status: 415, body: JSON.stringify(RESULTS), contentType: "text/plain" },
	])("returns $status as plain text for $name", async ({ status, body, contentType }) => {
		const response = await post(body, { contentType });

		expect(response.status).toBe(status);
		expect(response.headers.get("content-type")).toContain("text/plain");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it.each([
		{ name: "a missing API key", status: 401, authorization: null },
		{ name: "a wrong API key", status: 401, authorization: "Bearer wrong-key" },
		{ name: "an API key without the Bearer prefix", status: 400, authorization: API_KEY },
	])("returns $status as plain text for $name", async ({ status, authorization }) => {
		const response = await post(JSON.stringify(RESULTS), { authorization });

		expect(response.status).toBe(status);
		expect(response.headers.get("content-type")).toContain("text/plain");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("checks the API key before the request body", async () => {
		const response = await post("{}", { authorization: null });

		expect(response.status).toBe(401);
	});
});
