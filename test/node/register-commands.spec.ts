import process from "node:process";
import { afterEach, beforeEach, describe, it, expect, vi, type MockInstance } from "vitest";

// Importing the script does not run it, so each test re-imports it after setting the environment
// it should see, then calls run(). `register` is stubbed so no request reaches Discord.
const { register } = vi.hoisted(() => ({ register: vi.fn() }));

vi.mock("discord-hono", async (importOriginal) => ({
	...(await importOriginal<typeof import("discord-hono")>()),
	register,
}));

const ENV_KEYS = ["DISCORD_APP_ID", "DISCORD_APP_TOKEN", "DISCORD_GUILD_ID"] as const;

const registeredCommands = [
	{ id: "100", name: "ping", description: "Replies with Pong!", type: 1 },
	{
		id: "200",
		name: "echo",
		description: "Echoes back the text provided",
		type: 1,
		options: [
			{ type: 3, name: "text", description: "The text to echo back", required: true },
			{ type: 3, name: "note", description: "An optional note" },
		],
	},
];

const savedEnv: Record<string, string | undefined> = {};
let info: MockInstance<typeof console.info>;
let error: MockInstance<typeof console.error>;

async function loadScript(): Promise<void> {
	const { run } = await import("../../scripts/register-commands");
	await run();
}

function infoOutput(): string {
	return info.mock.calls.map((args) => args.join(" ")).join("\n");
}

beforeEach(() => {
	vi.resetModules();
	register.mockReset();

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

describe("register-commands script", () => {
	it("registers every command from the shared command map with the app credentials", async () => {
		register.mockResolvedValue(new Response(JSON.stringify(registeredCommands), { status: 200 }));

		await loadScript();
		await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(1));

		const [commands, appId, token, guildId, options] = register.mock.calls[0];
		// Commands are builder functions; `register` serialises each one with toJSON().
		expect(commands.map((command: { toJSON: () => { name: string } }) => command.toJSON().name).sort()).toEqual([
			"echo",
			"ping",
		]);
		expect(appId).toBe("app-123");
		expect(token).toBe("token-abc");
		expect(guildId).toBeUndefined();
		expect(options).toEqual({ silent: true });
	});

	it("registers globally and reports the result when DISCORD_GUILD_ID is unset", async () => {
		register.mockResolvedValue(new Response(JSON.stringify(registeredCommands), { status: 200 }));

		await loadScript();
		await vi.waitFor(() => expect(info).toHaveBeenCalled());

		expect(infoOutput()).toContain("✅ Registered 2 command(s) to global:");
		expect(process.exitCode).toBeUndefined();
	});

	it("scopes registration to the guild when DISCORD_GUILD_ID is set", async () => {
		process.env.DISCORD_GUILD_ID = "guild-999";
		register.mockResolvedValue(new Response(JSON.stringify(registeredCommands), { status: 200 }));

		await loadScript();
		await vi.waitFor(() => expect(info).toHaveBeenCalled());

		expect(register.mock.calls[0][3]).toBe("guild-999");
		expect(infoOutput()).toContain("✅ Registered 2 command(s) to guild guild-999:");
	});

	it("prints each registered command with its id, description and options", async () => {
		register.mockResolvedValue(new Response(JSON.stringify(registeredCommands), { status: 200 }));

		await loadScript();
		await vi.waitFor(() => expect(info).toHaveBeenCalled());

		expect(infoOutput()).toContain(
			[
				"  /ping (id: 100)",
				"    Replies with Pong!",
				"  /echo (id: 200)",
				"    Echoes back the text provided",
				"    - text [required]: The text to echo back",
				"    - note: An optional note",
			].join("\n"),
		);
	});

	it("reports an HTTP failure from Discord and sets a non-zero exit code", async () => {
		register.mockResolvedValue(new Response("Invalid token", { status: 401, statusText: "Unauthorized" }));

		await loadScript();
		await vi.waitFor(() => expect(error).toHaveBeenCalled());

		expect(error.mock.calls[0][0]).toBe("❌ Failed to register commands (global): HTTP 401 Unauthorized");
		expect(error.mock.calls[1][0]).toBe("Invalid token");
		expect(process.exitCode).toBe(1);
		expect(info).not.toHaveBeenCalled();
	});

	it("names the guild in the failure message when registering to a guild", async () => {
		process.env.DISCORD_GUILD_ID = "guild-999";
		register.mockResolvedValue(new Response("Missing Access", { status: 403, statusText: "Forbidden" }));

		await loadScript();
		await vi.waitFor(() => expect(error).toHaveBeenCalled());

		expect(error.mock.calls[0][0]).toBe("❌ Failed to register commands (guild guild-999): HTTP 403 Forbidden");
	});

	it("logs and sets a non-zero exit code when the request itself throws", async () => {
		const failure = new Error("network down");
		register.mockRejectedValue(failure);

		await loadScript();
		await vi.waitFor(() => expect(error).toHaveBeenCalled());

		expect(error).toHaveBeenCalledWith(failure);
		expect(process.exitCode).toBe(1);
	});
});
