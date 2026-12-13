import process from "node:process";
import { afterEach, beforeEach, describe, it, expect, vi, type MockInstance } from "vitest";
import type { APIEmoji } from "discord-api-types/v10";

// `createRest` and `writeFile` are stubbed so no request reaches Discord and the generated file is never overwritten.
const { createRest, rest, writeFile } = vi.hoisted(() => {
	const rest = vi.fn();
	return { createRest: vi.fn(() => rest), rest, writeFile: vi.fn() };
});

vi.mock("discord-hono", async (importOriginal) => ({
	...(await importOriginal<typeof import("discord-hono")>()),
	createRest,
}));

vi.mock("node:fs/promises", () => ({ writeFile }));

import {
	buildEmojiMap,
	emojiMarkup,
	fetchApplicationEmojis,
	main,
	renderEmojiModule,
	run,
} from "../../scripts/generate-emoji-map";

const ENV_KEYS = ["DISCORD_APP_ID", "DISCORD_APP_TOKEN"] as const;

function emoji(overrides: Partial<APIEmoji> & Pick<APIEmoji, "id" | "name">): APIEmoji {
	return { animated: false, available: true, require_colons: true, managed: false, roles: [], ...overrides };
}

const savedEnv: Record<string, string | undefined> = {};
let info: MockInstance<typeof console.info>;
let error: MockInstance<typeof console.error>;

beforeEach(() => {
	rest.mockReset();
	createRest.mockClear();
	writeFile.mockReset();

	for (const key of ENV_KEYS) {
		savedEnv[key] = process.env[key];
		delete process.env[key];
	}
	process.env.DISCORD_APP_ID = "app-123";
	process.env.DISCORD_APP_TOKEN = "token-abc";

	info = vi.spyOn(console, "info").mockImplementation(() => {});
	error = vi.spyOn(console, "error").mockImplementation(() => {});
	process.exitCode = undefined;
});

afterEach(() => {
	for (const key of ENV_KEYS) {
		if (savedEnv[key] === undefined) delete process.env[key];
		else process.env[key] = savedEnv[key];
	}
	info.mockRestore();
	error.mockRestore();
	process.exitCode = undefined;
});

describe("emojiMarkup", () => {
	it("renders a static emoji as <:name:id>", () => {
		expect(emojiMarkup(emoji({ id: "123", name: "Fire_Staff" }))).toBe("<:Fire_Staff:123>");
	});

	it("renders an animated emoji as <a:name:id>", () => {
		expect(emojiMarkup(emoji({ id: "456", name: "Spin", animated: true }))).toBe("<a:Spin:456>");
	});
});

describe("buildEmojiMap", () => {
	it("maps each emoji name to its markup, sorted by name", () => {
		const map = buildEmojiMap([emoji({ id: "2", name: "Linked_Sword" }), emoji({ id: "1", name: "Fire_Staff" })]);

		expect(Object.keys(map)).toEqual(["Fire_Staff", "Linked_Sword"]);
		expect(map).toEqual({
			Fire_Staff: "<:Fire_Staff:1>",
			Linked_Sword: "<:Linked_Sword:2>",
		});
	});

	it("skips emojis without a name", () => {
		expect(buildEmojiMap([emoji({ id: "9", name: null })])).toEqual({});
	});
});

describe("renderEmojiModule", () => {
	it("exports EMOJI_MAP with one entry per named emoji, sorted by name", () => {
		const source = renderEmojiModule([
			emoji({ id: "2", name: "Linked_Sword" }),
			emoji({ id: "1", name: "Fire_Staff" }),
		]);

		expect(source).toContain("export const EMOJI_MAP = {");
		expect(source.indexOf('"Fire_Staff"')).toBeLessThan(source.indexOf('"Linked_Sword"'));
		expect(source).toContain('\t"Fire_Staff": "<:Fire_Staff:1>",');
		expect(source).toContain('\t"Linked_Sword": "<:Linked_Sword:2>",');
	});

	it("produces a valid empty map when the application has no emojis", () => {
		const source = renderEmojiModule([]);

		expect(source).toContain("export const EMOJI_MAP = {");
		expect(source).toMatch(
			/\{\n\} as const satisfies Record<string, `<:\$\{string\}:\$\{number\}>` \| `<a:\$\{string\}:\$\{number\}>`>;\n$/,
		);
	});

	it("renders animated emojis with the animated markup", () => {
		const source = renderEmojiModule([emoji({ id: "456", name: "Spin", animated: true })]);

		expect(source).toContain('\t"Spin": "<a:Spin:456>",');
	});

	it("skips emojis without a name", () => {
		const source = renderEmojiModule([emoji({ id: "9", name: null })]);

		expect(source).not.toContain('"9"');
		expect(source).not.toMatch(/^\t"/m);
	});
});

describe("fetchApplicationEmojis", () => {
	it("lists the application's emojis with the bot token and returns the items", async () => {
		const items = [emoji({ id: "1", name: "Fire_Staff" })];
		rest.mockResolvedValue(new Response(JSON.stringify({ items }), { status: 200 }));

		const result = await fetchApplicationEmojis("bot-token", "app-123");

		expect(createRest).toHaveBeenCalledWith("bot-token");
		expect(rest).toHaveBeenCalledWith("GET", "/applications/{application.id}/emojis", ["app-123"]);
		expect(result).toEqual(items);
	});

	it("throws with the status and Discord's error body when the request fails", async () => {
		rest.mockResolvedValue(new Response('{"message":"401: Unauthorized"}', { status: 401 }));

		await expect(fetchApplicationEmojis("bad-token", "app-123")).rejects.toThrow(
			'Discord returned HTTP 401: {"message":"401: Unauthorized"}',
		);
	});
});

describe("main", () => {
	it("writes the generated module to src/Discord/emoji-map.generated.ts", async () => {
		const items = [emoji({ id: "1", name: "Fire_Staff" })];
		rest.mockResolvedValue(new Response(JSON.stringify({ items }), { status: 200 }));

		await main();

		expect(writeFile).toHaveBeenCalledTimes(1);
		const [path, contents, encoding] = writeFile.mock.calls[0];
		expect(String(path).replaceAll("\\", "/")).toMatch(/src\/Discord\/emoji-map\.generated\.ts$/);
		expect(contents).toBe(renderEmojiModule(items));
		expect(encoding).toBe("utf8");
	});

	it("fails without calling Discord when the bot token is missing", async () => {
		delete process.env.DISCORD_APP_TOKEN;

		await main();

		expect(rest).not.toHaveBeenCalled();
		expect(writeFile).not.toHaveBeenCalled();
		expect(process.exitCode).toBe(1);
		expect(error).toHaveBeenCalledWith(expect.stringContaining("DISCORD_APP_TOKEN and DISCORD_APP_ID"));
	});

	it("fails without calling Discord when the application ID is missing", async () => {
		delete process.env.DISCORD_APP_ID;

		await main();

		expect(rest).not.toHaveBeenCalled();
		expect(process.exitCode).toBe(1);
	});
});

describe("run", () => {
	it("reports an unexpected failure and sets a non-zero exit code without writing the file", async () => {
		rest.mockResolvedValue(new Response("boom", { status: 500 }));

		await run();

		expect(writeFile).not.toHaveBeenCalled();
		expect(process.exitCode).toBe(1);
		expect(error).toHaveBeenCalledWith(expect.any(Error));
	});
});
