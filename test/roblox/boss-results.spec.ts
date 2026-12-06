import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, describe, it, expect, vi } from "vitest";
import worker from "../../src/index";

// Covers POST /roblox/boss-results: bearer-token authorization, payload validation, and delivery
// of the embed to the boss-results channel as the bot. Discord is never called for real: fetch is mocked.

const TOKEN = "test-roblox-boss-token";
const BOT_TOKEN = "test-discord-bot-token";
const CHANNEL_ID = "123456789012345678";
const MESSAGES_URL = `https://discord.com/api/v10/channels/${CHANNEL_ID}/messages`;

// The test env has no secrets, so inject known values for these tests.
const configuredEnv = {
	...env,
	ROBLOX_BOSS_RESULTS_TOKEN: TOKEN,
	DISCORD_APP_TOKEN: BOT_TOKEN,
	DISCORD_BOSS_CHANNEL_ID: CHANNEL_ID,
} as Env;

const validPayload = {
	GameMode: "Legacy",
	BossName: "Sir Kadee",
	TotalCasualties: 6,
	TotalDamage: 2500,
	PeakDPS: 300,
	BossTime: 120,
	BossScore: 5000,
	BossRank: 2,
	Team: {
		xKenis: {
			UserID: 17241219,
			Damage: 2500,
			Healing: 1000,
			Cash: 250,
			XP: 125,
			Contribution: 0.5,
			Casualties: 5,
			Loadout: ["Linked Sword", "Fire Staff"],
		},
	},
	Bonuses: ["Boss Only"],
	Penalties: ["BYF"],
};

async function postBossResults(options: { headers?: Record<string, string>; body?: string; testEnv?: Env } = {}) {
	const { headers = {}, body, testEnv = configuredEnv } = options;
	const ctx = createExecutionContext();
	const request = new Request("https://example.com/roblox/boss-results", {
		method: "POST",
		headers,
		body,
	});
	const response = await worker.fetch(request, testEnv, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

const authorized = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };

afterEach(() => {
	vi.restoreAllMocks();
});

describe("POST /roblox/boss-results: bearer token authorization", () => {
	it("rejects a request with no Authorization header with 401", async () => {
		const response = await postBossResults();

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "Unauthorized" });
	});

	it("rejects a wrong bearer token with 401", async () => {
		const response = await postBossResults({ headers: { Authorization: "Bearer not-the-token" } });

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "Unauthorized" });
	});

	it("rejects a token that is only a prefix of the configured token with 401", async () => {
		const response = await postBossResults({ headers: { Authorization: `Bearer ${TOKEN.slice(0, -1)}` } });

		expect(response.status).toBe(401);
	});

	it("rejects a non-Bearer scheme with 400", async () => {
		const response = await postBossResults({ headers: { Authorization: `Basic ${TOKEN}` } });

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "Bad Request" });
	});

	it("returns 500 when the token secret is not configured", async () => {
		const unconfigured = { ...env, ROBLOX_BOSS_RESULTS_TOKEN: undefined } as unknown as Env;

		const response = await postBossResults({ headers: { Authorization: `Bearer ${TOKEN}` }, testEnv: unconfigured });

		expect(response.status).toBe(500);
	});

	it("returns 500 when the configured token secret is an empty string", async () => {
		const emptyToken = { ...env, ROBLOX_BOSS_RESULTS_TOKEN: "" } as Env;

		const response = await postBossResults({ headers: { Authorization: "Bearer " }, testEnv: emptyToken });

		expect(response.status).toBe(500);
	});
});

describe("POST /roblox/boss-results: payload validation", () => {
	it("returns 400 for a body that is not valid JSON", async () => {
		const response = await postBossResults({ headers: authorized, body: "{not json" });

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "Request body must be valid JSON" });
	});

	it("returns 400 and names the missing field", async () => {
		const { BossScore: _omitted, ...incomplete } = validPayload;
		const response = await postBossResults({ headers: authorized, body: JSON.stringify(incomplete) });

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			error: "Invalid boss results payload",
			issues: [expect.objectContaining({ path: "BossScore" })],
		});
	});

	it("returns 400 and gives the full path and reason for a wrong player field type", async () => {
		const bad = { ...validPayload, Team: { xKenis: { ...validPayload.Team.xKenis, Damage: "lots" } } };
		const response = await postBossResults({ headers: authorized, body: JSON.stringify(bad) });

		expect(response.status).toBe(400);
		const body = (await response.json()) as { issues: { path: string; message: string }[] };
		expect(body.issues).toHaveLength(1);
		expect(body.issues[0].path).toBe("Team.xKenis.Damage");
		expect(body.issues[0].message).toBeTruthy();
	});

	it("does not call Discord when validation fails", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");

		await postBossResults({ headers: authorized, body: "{}" });

		expect(fetchSpy).not.toHaveBeenCalled();
	});
});

describe("POST /roblox/boss-results: Discord delivery", () => {
	it("posts an embed to the configured channel as the bot and returns 200", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));

		const response = await postBossResults({ headers: authorized, body: JSON.stringify(validPayload) });

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
		expect(fetchSpy).toHaveBeenCalledTimes(1);

		const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
		expect(url).toBe(MESSAGES_URL);
		expect(init.method).toBe("POST");
		expect(new Headers(init.headers).get("Authorization")).toBe(`Bot ${BOT_TOKEN}`);

		const sent = JSON.parse(init.body as string);
		expect(sent.allowed_mentions).toEqual({ parse: [] });
		expect(sent.embeds).toHaveLength(1);
		expect(sent.embeds[0].author.name).toBe("Sir Kadee (Legacy)");
		expect(sent.embeds[0].title).toBe("Boss Results");
		expect(sent.embeds[0].description).toContain("Damage Dealt: 2500");
		expect(sent.embeds[0].fields).toContainEqual(expect.objectContaining({ name: "Team Composition" }));
		expect(sent.embeds[0].fields).toContainEqual({ name: "Bonuses", value: "Boss Only" });
		expect(sent.embeds[0].fields).toContainEqual({ name: "Penalties", value: "BYF" });
	});

	it("shows None for empty bonus, penalty, and team lists", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
		const payload = { ...validPayload, Team: {}, Bonuses: [], Penalties: [] };

		await postBossResults({ headers: authorized, body: JSON.stringify(payload) });

		const sent = JSON.parse((fetchSpy.mock.calls[0] as [string, RequestInit])[1].body as string);
		expect(sent.embeds[0].fields).toContainEqual({ name: "Team Composition", value: "None" });
		expect(sent.embeds[0].fields).toContainEqual({ name: "Bonuses", value: "None" });
		expect(sent.embeds[0].fields).toContainEqual({ name: "Penalties", value: "None" });
	});

	it("keeps the team field within Discord's 1024-character limit", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
		const team = Object.fromEntries(
			Array.from({ length: 20 }, (_, i) => [`Player${i}`, { ...validPayload.Team.xKenis, UserID: i }]),
		);

		await postBossResults({ headers: authorized, body: JSON.stringify({ ...validPayload, Team: team }) });

		const sent = JSON.parse((fetchSpy.mock.calls[0] as [string, RequestInit])[1].body as string);
		const teamField = sent.embeds[0].fields.find((f: { name: string }) => f.name === "Team Composition");
		expect(teamField.value.length).toBeLessThanOrEqual(1024);
	});

	it("returns 502 and logs Discord's error body when Discord rejects the message", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response('{"code":50035}', { status: 400 }));
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		const response = await postBossResults({ headers: authorized, body: JSON.stringify(validPayload) });

		expect(response.status).toBe(502);
		expect(await response.json()).toEqual({ error: "Failed to deliver boss results to Discord" });
		expect(errorSpy).toHaveBeenCalledWith(expect.any(String), 400, '{"code":50035}');
	});

	it("returns 502 when the request to Discord fails at the network level", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("network down"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		const response = await postBossResults({ headers: authorized, body: JSON.stringify(validPayload) });

		expect(response.status).toBe(502);
		expect(await response.json()).toEqual({ error: "Failed to deliver boss results to Discord" });
	});

	it("returns 500 without calling Discord when the bot token is not configured", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		const unconfigured = { ...configuredEnv, DISCORD_APP_TOKEN: undefined } as unknown as Env;

		const response = await postBossResults({
			headers: authorized,
			body: JSON.stringify(validPayload),
			testEnv: unconfigured,
		});

		expect(response.status).toBe(500);
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it("returns 500 without calling Discord when the channel ID is not configured", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		const unconfigured = { ...configuredEnv, DISCORD_BOSS_CHANNEL_ID: undefined } as unknown as Env;

		const response = await postBossResults({
			headers: authorized,
			body: JSON.stringify(validPayload),
			testEnv: unconfigured,
		});

		expect(response.status).toBe(500);
		expect(fetchSpy).not.toHaveBeenCalled();
	});
});
