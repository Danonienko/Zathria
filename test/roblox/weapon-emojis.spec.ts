import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, describe, it, expect, vi } from "vitest";
import type { APIEmoji } from "discord-api-types/v10";
import worker from "../../src/index";
import { buildWeaponEmojiMap } from "../../src/Roblox/emoji";

// Covers GET /roblox/weapon-emojis: bearer-token authorization, the emoji map it returns, and Discord failures.
// Discord is never called for real: fetch is mocked.

const TOKEN = "test-roblox-boss-token";
const BOT_TOKEN = "test-discord-bot-token";
const APP_ID = "1575980563058397274";
const EMOJIS_URL = `https://discord.com/api/v10/applications/${APP_ID}/emojis`;

const configuredEnv = {
	...env,
	ROBLOX_BOSS_RESULTS_TOKEN: TOKEN,
	DISCORD_APP_TOKEN: BOT_TOKEN,
	DISCORD_APP_ID: APP_ID,
} as Env;

const authorized = { Authorization: `Bearer ${TOKEN}` };

function emoji(overrides: Partial<APIEmoji> & Pick<APIEmoji, "id" | "name">): APIEmoji {
	return { animated: false, available: true, require_colons: true, managed: false, roles: [], ...overrides };
}

async function getWeaponEmojis(options: { headers?: Record<string, string>; testEnv?: Env } = {}) {
	const { headers = {}, testEnv = configuredEnv } = options;
	const ctx = createExecutionContext();
	const request = new Request("https://example.com/roblox/weapon-emojis", { method: "GET", headers });
	const response = await worker.fetch(request, testEnv, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("GET /roblox/weapon-emojis: bearer token authorization", () => {
	it("rejects a request with no Authorization header with 401", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");

		const response = await getWeaponEmojis();

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "Unauthorized" });
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it("rejects a wrong bearer token with 401 without calling Discord", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");

		const response = await getWeaponEmojis({ headers: { Authorization: "Bearer not-the-token" } });

		expect(response.status).toBe(401);
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it("returns 500 without calling Discord when the bot token is not configured", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		const unconfigured = { ...configuredEnv, DISCORD_APP_TOKEN: undefined } as unknown as Env;

		const response = await getWeaponEmojis({ headers: authorized, testEnv: unconfigured });

		expect(response.status).toBe(500);
		expect(fetchSpy).not.toHaveBeenCalled();
	});
});

describe("GET /roblox/weapon-emojis: emoji map", () => {
	it("lists the application's emojis as the bot and returns the name-to-markup map", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(
				JSON.stringify({
					items: [emoji({ id: "2", name: "Linked_Sword" }), emoji({ id: "1", name: "Fire_Staff" })],
				}),
				{ status: 200 },
			),
		);

		const response = await getWeaponEmojis({ headers: authorized });

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			Fire_Staff: "<:Fire_Staff:1>",
			Linked_Sword: "<:Linked_Sword:2>",
		});

		const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
		expect(url).toBe(EMOJIS_URL);
		expect(new Headers(init.headers).get("Authorization")).toBe(`Bot ${BOT_TOKEN}`);
	});

	it("returns 502 and logs Discord's error when the emoji listing fails", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response('{"code":20012}', { status: 403 }));
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		const response = await getWeaponEmojis({ headers: authorized });

		expect(response.status).toBe(502);
		expect(await response.json()).toEqual({ error: "Failed to fetch emojis from Discord" });
		expect(errorSpy).toHaveBeenCalledWith(
			"Failed to list application emojis",
			expect.objectContaining({ message: 'Discord returned HTTP 403: {"code":20012}' }),
		);
	});

	it("returns 502 when the request to Discord fails at the network level", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("network down"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		const response = await getWeaponEmojis({ headers: authorized });

		expect(response.status).toBe(502);
	});
});

describe("buildWeaponEmojiMap", () => {
	it("renders animated emojis as <a:name:id>", () => {
		expect(buildWeaponEmojiMap([emoji({ id: "9", name: "Spin", animated: true })])).toEqual({
			Spin: "<a:Spin:9>",
		});
	});

	it("skips emojis without a name", () => {
		expect(buildWeaponEmojiMap([emoji({ id: "9", name: null })])).toEqual({});
	});

	it("returns keys sorted by name", () => {
		const map = buildWeaponEmojiMap([emoji({ id: "2", name: "Zed" }), emoji({ id: "1", name: "Alpha" })]);

		expect(Object.keys(map)).toEqual(["Alpha", "Zed"]);
	});
});
