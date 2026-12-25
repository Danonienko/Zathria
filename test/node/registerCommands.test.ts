import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import features from "#discord/features/index.ts";
import factory from "#discord/init.ts";

import discordConfig from "../../discord.config.ts";
import registerCommands from "../../scripts/registerCommands.ts";

const API = "https://discord.com/api/v10";
const TOKEN = "fake-token";
const GUILD = "123";

const { development, production } = discordConfig.apps;
const unauthorized = { message: "401: Unauthorized", code: 0 };

// Every test replaces fetch, so nothing here can reach the Discord API.
const fetchMock = vi.fn<typeof fetch>();
const originalArgv = process.argv;

function setArgs(...args: string[]) {
	process.argv = ["node", "registerCommands.ts", ...args];
}

beforeEach(() => {
	fetchMock.mockReset();
	fetchMock.mockImplementation(async () => Response.json([]));
	vi.stubGlobal("fetch", fetchMock);
	vi.stubEnv("DISCORD_BOT_TOKEN", TOKEN);

	vi.spyOn(console, "log").mockImplementation(() => {});
	vi.spyOn(console, "info").mockImplementation(() => {});
	vi.spyOn(console, "warn").mockImplementation(() => {});
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	process.argv = originalArgv;
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe("arguments", () => {
	it.each([
		{ name: "missing", args: [`--guild=${GUILD}`] },
		{ name: "unknown", args: ["--mode=staging", `--guild=${GUILD}`] },
	])("rejects a mode that is $name", async ({ args }) => {
		setArgs(...args);

		await expect(registerCommands()).rejects.toThrow("Invalid mode");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("rejects when neither --guild nor --global is given", async () => {
		setArgs("--mode=development");

		await expect(registerCommands()).rejects.toThrow("--guild must be provided");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("rejects unknown flags", async () => {
		setArgs("--mode=development", `--guild=${GUILD}`, "--nope");

		await expect(registerCommands()).rejects.toThrow("--nope");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("rejects when the bot token is empty", async () => {
		vi.stubEnv("DISCORD_BOT_TOKEN", "");
		setArgs("--mode=development", `--guild=${GUILD}`);

		await expect(registerCommands()).rejects.toThrow("DISCORD_BOT_TOKEN");
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe("request", () => {
	it.each([
		{ mode: "development", appId: development.id },
		{ mode: "production", appId: production.id },
	])("registers to the guild with the $mode app", async ({ mode, appId }) => {
		setArgs(`--mode=${mode}`, `--guild=${GUILD}`);

		await expect(registerCommands()).resolves.toBe(0);
		expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
			`${API}/applications/${appId}/guilds/${GUILD}/commands`,
			expect.objectContaining({
				method: "PUT",
				headers: expect.objectContaining({ Authorization: `Bot ${TOKEN}` }),
			})
		);
		expect(console.warn).not.toHaveBeenCalled();
	});

	it("registers globally with --global", async () => {
		setArgs("--mode=development", "--global");

		await expect(registerCommands()).resolves.toBe(0);
		expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
			`${API}/applications/${development.id}/commands`,
			expect.anything()
		);
	});

	it("warns and registers to the guild when --guild and --global are both given", async () => {
		setArgs("--mode=development", `--guild=${GUILD}`, "--global");

		await expect(registerCommands()).resolves.toBe(0);
		expect(console.warn).toHaveBeenCalledOnce();
		expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
			`${API}/applications/${development.id}/guilds/${GUILD}/commands`,
			expect.anything()
		);
	});

	it("sends every command in the features index", async () => {
		setArgs("--mode=development", `--guild=${GUILD}`);
		await registerCommands();

		const body = await new Response(fetchMock.mock.calls[0]?.[1]?.body).json();
		const expected = JSON.parse(JSON.stringify(factory.getCommands([...features])));

		expect(expected).not.toHaveLength(0);
		expect(body).toEqual(expected);
	});
});

it("returns 1 when Discord rejects the request", async () => {
	fetchMock.mockImplementation(async () => Response.json(unauthorized, { status: 401 }));
	setArgs("--mode=development", `--guild=${GUILD}`);

	await expect(registerCommands()).resolves.toBe(1);
	expect(console.error).toHaveBeenCalledOnce();
});

// `import.meta.main` is only true when Node runs the file directly, so the exit code needs a real process.
describe("process exit code", () => {
	const script = resolve(import.meta.dirname, "../../scripts/registerCommands.ts");

	it.each([
		{ status: 200, body: [], exitCode: 0 },
		{ status: 401, body: unauthorized, exitCode: 1 },
	])(
		"is $exitCode when Discord responds with $status",
		({ status, body, exitCode }) => {
			const mock = `globalThis.fetch = async () => Response.json(${JSON.stringify(body)}, { status: ${status} });`;
			const preload = `data:text/javascript,${encodeURIComponent(mock)}`;

			const result = spawnSync(
				process.execPath,
				["--import", preload, script, "--mode=development", `--guild=${GUILD}`],
				{ encoding: "utf8", env: { ...process.env, DISCORD_BOT_TOKEN: TOKEN, NODE_OPTIONS: "" }, timeout: 10_000 }
			);

			// The registration log proves the script ran, and did not just exit early with the same code.
			expect(result.stdout + result.stderr).toContain("Guild Command Registration");
			expect(result.status).toBe(exitCode);
		},
		15_000
	);
});
