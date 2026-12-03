import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, describe, it, expect, vi } from "vitest";
import worker from "../../src/index";

// Covers POST /roblox/boss-results: bearer-token authorization, payload validation, and delivery
// of the embed to the Discord webhook. Discord is never called for real: fetch is mocked.

const TOKEN = "test-roblox-boss-token";
const WEBHOOK_URL = "https://discord.com/api/webhooks/test-id/test-token";

// The test env has no secrets, so inject known values for these tests.
const configuredEnv = {
	...env,
	ROBLOX_BOSS_RESULTS_TOKEN: TOKEN,
	DISCORD_WEBHOOK_URL: WEBHOOK_URL,
} as Env;

const validPayload = {
	GameMode: "Legacy",
	TotalCasualties: 6,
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

	it("does not call the Discord webhook when validation fails", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");

		await postBossResults({ headers: authorized, body: "{}" });

		expect(fetchSpy).not.toHaveBeenCalled();
	});
});

describe("POST /roblox/boss-results: Discord delivery", () => {
	it("posts an embed to the configured webhook and returns 200", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));

		const response = await postBossResults({ headers: authorized, body: JSON.stringify(validPayload) });

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
		expect(fetchSpy).toHaveBeenCalledTimes(1);

		const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
		expect(url).toBe(WEBHOOK_URL);
		expect(init.method).toBe("POST");

		const sent = JSON.parse(init.body as string);
		expect(sent.allowed_mentions).toEqual({ parse: [] });
		expect(sent.embeds).toHaveLength(1);
		expect(sent.embeds[0].title).toBe("Boss Results: Legacy");
		expect(sent.embeds[0].description).toContain("xKenis");
		expect(sent.embeds[0].fields).toContainEqual({ name: "Bonuses", value: "Boss Only", inline: false });
		expect(sent.embeds[0].fields).toContainEqual({ name: "Penalties", value: "BYF", inline: false });
	});

	it("shows None for empty bonus and penalty lists", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
		const payload = { ...validPayload, Bonuses: [], Penalties: [] };

		await postBossResults({ headers: authorized, body: JSON.stringify(payload) });

		const sent = JSON.parse((fetchSpy.mock.calls[0] as [string, RequestInit])[1].body as string);
		expect(sent.embeds[0].fields).toContainEqual({ name: "Bonuses", value: "None", inline: false });
		expect(sent.embeds[0].fields).toContainEqual({ name: "Penalties", value: "None", inline: false });
	});

	it("returns 502 when Discord rejects the webhook call", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("nope", { status: 404 }));

		const response = await postBossResults({ headers: authorized, body: JSON.stringify(validPayload) });

		expect(response.status).toBe(502);
		expect(await response.json()).toEqual({ error: "Failed to deliver boss results to Discord" });
	});

	it("returns 502 when the request to Discord fails at the network level", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("network down"));

		const response = await postBossResults({ headers: authorized, body: JSON.stringify(validPayload) });

		expect(response.status).toBe(502);
	});

	it("returns 500 without calling Discord when the webhook URL is not configured", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		const unconfigured = { ...configuredEnv, DISCORD_WEBHOOK_URL: undefined } as unknown as Env;

		const response = await postBossResults({
			headers: authorized,
			body: JSON.stringify(validPayload),
			testEnv: unconfigured,
		});

		expect(response.status).toBe(500);
		expect(fetchSpy).not.toHaveBeenCalled();
	});
});
