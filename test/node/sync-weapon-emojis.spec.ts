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

import { emojiMarkup, fetchApplicationEmojis } from "../../src/Roblox/emoji";
import { main, renderEmojiModule } from "../../scripts/sync-weapon-emojis";

function emoji(overrides: Partial<APIEmoji> & Pick<APIEmoji, "id" | "name">): APIEmoji {
	return { animated: false, available: true, require_colons: true, managed: false, roles: [], ...overrides };
}

describe("emojiMarkup", () => {
	it("renders a static emoji as <:name:id>", () => {
		expect(emojiMarkup(emoji({ id: "123", name: "Fire_Staff" }))).toBe("<:Fire_Staff:123>");
	});

	it("renders an animated emoji as <a:name:id>", () => {
		expect(emojiMarkup(emoji({ id: "456", name: "Spin", animated: true }))).toBe("<a:Spin:456>");
	});
});

describe("renderEmojiModule", () => {
	it("maps each emoji name to its markup, sorted by name", () => {
		const source = renderEmojiModule([
			emoji({ id: "2", name: "Linked_Sword" }),
			emoji({ id: "1", name: "Fire_Staff" }),
		]);

		expect(source).toContain("export const WEAPON_EMOJI: Readonly<Record<string, string>> = {");
		expect(source.indexOf('"Fire_Staff"')).toBeLessThan(source.indexOf('"Linked_Sword"'));
		expect(source).toContain('\t"Fire_Staff": "<:Fire_Staff:1>",');
		expect(source).toContain('\t"Linked_Sword": "<:Linked_Sword:2>",');
	});

	it("produces a valid empty map when the application has no emojis", () => {
		const source = renderEmojiModule([]);

		expect(source).toContain("export const WEAPON_EMOJI");
		expect(source).toMatch(/\{\n\};\n$/);
	});

	it("skips emojis without a name", () => {
		const source = renderEmojiModule([emoji({ id: "9", name: null })]);

		expect(source).not.toContain('"9"');
		expect(source).not.toContain("<:");
	});
});

describe("fetchApplicationEmojis", () => {
	afterEach(() => {
		rest.mockReset();
		createRest.mockClear();
	});

	it("lists the application's emojis with the bot token and returns the items", async () => {
		const items = [emoji({ id: "1", name: "Fire_Staff" })];
		rest.mockResolvedValue(new Response(JSON.stringify({ items }), { status: 200 }));

		const result = await fetchApplicationEmojis("bot-token", "app-123");

		expect(createRest).toHaveBeenCalledWith("bot-token");
		expect(rest).toHaveBeenCalledWith("GET", "/applications/{application.id}/emojis", ["app-123"]);
		expect(result).toEqual(items);
	});

	it("throws with the status and Discord's error body when the request fails", async () => {
		rest.mockResolvedValue(new Response('{"code":50001}', { status: 403 }));

		await expect(fetchApplicationEmojis("bot-token", "app-123")).rejects.toThrow(
			'Discord returned HTTP 403: {"code":50001}',
		);
	});
});

describe("main", () => {
	let info: MockInstance<typeof console.info>;
	let error: MockInstance<typeof console.error>;
	const savedEnv: Record<string, string | undefined> = {};

	beforeEach(() => {
		for (const key of ["DISCORD_APP_TOKEN", "DISCORD_APP_ID"]) {
			savedEnv[key] = process.env[key];
			delete process.env[key];
		}
		info = vi.spyOn(console, "info").mockImplementation(() => {});
		error = vi.spyOn(console, "error").mockImplementation(() => {});
		process.exitCode = undefined;
		writeFile.mockReset();
		rest.mockReset();
	});

	afterEach(() => {
		for (const [key, value] of Object.entries(savedEnv)) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
		info.mockRestore();
		error.mockRestore();
		process.exitCode = undefined;
	});

	it("fails without calling Discord when the bot token or application ID is missing", async () => {
		process.env.DISCORD_APP_ID = "app-123";

		await main();

		expect(error).toHaveBeenCalledWith(expect.stringContaining("DISCORD_APP_TOKEN and DISCORD_APP_ID must be set"));
		expect(process.exitCode).toBe(1);
		expect(rest).not.toHaveBeenCalled();
		expect(writeFile).not.toHaveBeenCalled();
	});

	it("writes the generated module and lists each emoji it found", async () => {
		process.env.DISCORD_APP_TOKEN = "bot-token";
		process.env.DISCORD_APP_ID = "app-123";
		rest.mockResolvedValue(
			new Response(JSON.stringify({ items: [emoji({ id: "1", name: "Fire_Staff" })] }), { status: 200 }),
		);

		await main();

		expect(writeFile).toHaveBeenCalledTimes(1);
		const [path, content, encoding] = writeFile.mock.calls[0];
		expect(String(path)).toMatch(/weapon-emojis\.generated\.ts$/);
		expect(content).toContain('"Fire_Staff": "<:Fire_Staff:1>"');
		expect(encoding).toBe("utf8");
		expect(info).toHaveBeenCalledWith("✅ Wrote 1 emoji(s) to src/Roblox/weapon-emojis.generated.ts");
		expect(info).toHaveBeenCalledWith("  Fire_Staff (id: 1)");
		expect(process.exitCode).toBeUndefined();
	});

	it("writes nothing and sets a non-zero exit code when Discord rejects the request", async () => {
		process.env.DISCORD_APP_TOKEN = "bot-token";
		process.env.DISCORD_APP_ID = "app-123";
		rest.mockResolvedValue(new Response("Unauthorized", { status: 401 }));

		await expect(main()).rejects.toThrow("Discord returned HTTP 401: Unauthorized");
		expect(writeFile).not.toHaveBeenCalled();
	});
});
