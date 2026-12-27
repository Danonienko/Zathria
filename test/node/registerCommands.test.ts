import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import features from "#discord/features/index.ts";
import factory from "#discord/init.ts";

import discordConfig from "../../discord.config.ts";
import { registerCommands } from "../../scripts/registerCommands.ts";

const API = "https://discord.com/api/v10";
const TOKEN = "fake-token";
const GUILD = "123";

const { development, staging, production } = discordConfig.apps;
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
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	process.argv = originalArgv;
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe("arguments", () => {
	// discord-hono registers globally when the guild is empty, so an empty --guild must fail too.
	it.each([
		{ name: "--mode is omitted", args: [`--guild=${GUILD}`], error: "--mode must be supplied" },
		{ name: "the mode has no app", args: ["--mode=nope", `--guild=${GUILD}`], error: 'App "nope" not found' },
		{ name: "--guild is omitted", args: ["--mode=development"], error: "--guild must be supplied" },
		{ name: "--guild is empty", args: ["--mode=development", "--guild="], error: "--guild must be supplied" },
		{ name: "--global is given", args: ["--mode=development", `--guild=${GUILD}`, "--global"], error: "--global" },
		{ name: "a flag is unknown", args: ["--mode=development", `--guild=${GUILD}`, "--nope"], error: "--nope" },
	])("returns 1 without sending a request when $name", async ({ args, error }) => {
		setArgs(...args);

		await expect(registerCommands()).resolves.toBe(1);
		expect(console.error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(error));
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("returns 1 without sending a request when the bot token is empty", async () => {
		vi.stubEnv("DISCORD_BOT_TOKEN", "");
		setArgs("--mode=development", `--guild=${GUILD}`);

		await expect(registerCommands()).resolves.toBe(1);
		expect(console.error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("DISCORD_BOT_TOKEN"));
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe("request", () => {
	it.each([
		{ mode: "development", appId: development.id },
		{ mode: "staging", appId: staging.id },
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
	expect(console.error).toHaveBeenLastCalledWith(JSON.stringify(unauthorized));
});

it.each([
	{ name: "the message of an error", thrown: new Error("boom") },
	{ name: "a thrown value that is not an error", thrown: "boom" },
])("returns 1 and prints $name when the request fails", async ({ thrown }) => {
	fetchMock.mockRejectedValue(thrown);
	setArgs("--mode=development", `--guild=${GUILD}`);

	await expect(registerCommands()).resolves.toBe(1);
	expect(console.error).toHaveBeenLastCalledWith("boom");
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
