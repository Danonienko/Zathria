import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
	type APIApplicationCommand,
	ApplicationCommandOptionType,
	ApplicationCommandType,
	ApplicationIntegrationType,
	InteractionContextType,
	PermissionFlagsBits,
} from "discord-api-types/v10";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import Commands from "#discord/app/commands/index.ts";

import { DISCORD_APP_TEST_SERVER_ID, DISCORD_APPS } from "../../../discord.config.ts";
import {
	cli,
	commandsEndpoint,
	describeCommand,
	describePermissions,
	getCommandBodies,
	loadEnv,
	main,
	parseCliArgs,
	registerCommands,
	summarizeCommandBody,
} from "../../../scripts/register-commands.ts";

const TOKEN = "test-token";
const PRODUCTION_TOKEN = "production-token";
const DEVELOPMENT_APP_ID = DISCORD_APPS.development.id;
const PRODUCTION_APP_ID = DISCORD_APPS.production.id;
const API = "https://discord.com/api/v10";

/** Every command in the barrel, as Discord expects to receive it. */
const expectedBodies = Object.values(Commands).map(({ command }) => command.toJSON());

const fetchMock = vi.fn<typeof fetch>();

/** The request the script sent to Discord on the `call`-th fetch. */
function sentRequest(call = 0) {
	const [input, init] = fetchMock.mock.calls[call]!;
	return {
		url: input instanceof Request ? input.url : input.toString(),
		method: init?.method,
		headers: new Headers(init?.headers),
		body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
	};
}

/** Makes Discord answer the bulk overwrite with the commands it was sent, each given an id and a version. */
function respondWithSentCommands() {
	fetchMock.mockImplementation(async (_input, init) => {
		const sent = JSON.parse(init?.body as string) as { name: string }[];
		return Response.json(sent.map((command, index) => ({ ...command, id: String(index + 1), version: "1" })));
	});
}

beforeEach(() => {
	vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
	fetchMock.mockReset();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("parseCliArgs", () => {
	it("defaults to development mode, the test server and the mode's .env file", () => {
		expect(parseCliArgs([])).toEqual({ mode: "development", global: false, envFile: undefined });
	});

	it("reads --global", () => {
		expect(parseCliArgs(["--global"])).toEqual({ mode: "development", global: true, envFile: undefined });
	});

	it("reads --mode", () => {
		expect(parseCliArgs(["--mode", "production"])).toEqual({ mode: "production", global: false, envFile: undefined });
	});

	it("rejects an unknown mode", () => {
		expect(() => parseCliArgs(["--mode", "staging"])).toThrow(`Unknown mode "staging". Use development or production.`);
	});

	it("reads --env-file", () => {
		expect(parseCliArgs(["--env-file", ".env.production", "--global"])).toEqual({
			mode: "development",
			global: true,
			envFile: ".env.production",
		});
	});

	it("rejects --mode or --env-file without a value", () => {
		expect(() => parseCliArgs(["--mode"])).toThrow();
		expect(() => parseCliArgs(["--env-file"])).toThrow();
	});

	it("rejects an unknown flag", () => {
		expect(() => parseCliArgs(["--guild"])).toThrow();
	});
});

describe("getCommandBodies", () => {
	it("returns the definition of every command in the barrel", () => {
		// discord-hono's builders are proxies that throw on unknown keys, so compare their JSON, not the objects.
		expect(JSON.parse(JSON.stringify(getCommandBodies()))).toEqual(expectedBodies);
	});
});

describe("registerCommands", () => {
	it("overwrites the server's commands when given a guild id", async () => {
		respondWithSentCommands();

		const registered = await registerCommands({
			commands: getCommandBodies(),
			applicationId: "app-id",
			token: TOKEN,
			guildId: "guild-id",
		});

		expect(fetchMock).toHaveBeenCalledOnce();
		const request = sentRequest();
		expect(request.url).toBe(`${API}/applications/app-id/guilds/guild-id/commands`);
		expect(request.method).toBe("PUT");
		expect(request.headers.get("authorization")).toBe(`Bot ${TOKEN}`);
		expect(request.body).toEqual(expectedBodies);
		expect(registered).toMatchObject(expectedBodies.map(({ name }, index) => ({ id: String(index + 1), name })));
	});

	it("overwrites the global commands when given no guild id", async () => {
		respondWithSentCommands();

		await registerCommands({ commands: getCommandBodies(), applicationId: "app-id", token: TOKEN });

		expect(sentRequest().url).toBe(`${API}/applications/app-id/commands`);
	});

	it("throws without calling Discord when the token is missing", async () => {
		await expect(
			registerCommands({ commands: getCommandBodies(), applicationId: "app-id", token: undefined })
		).rejects.toThrow("DISCORD_APP_TOKEN is not set");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("throws with Discord's status and body when Discord rejects the request", async () => {
		fetchMock.mockResolvedValue(
			Response.json({ message: "401: Unauthorized", code: 0 }, { status: 401, statusText: "Unauthorized" })
		);

		await expect(
			registerCommands({ commands: getCommandBodies(), applicationId: "app-id", token: TOKEN })
		).rejects.toThrow("Discord rejected the command registration: 401 Unauthorized");
	});

	it("puts the endpoint and Discord's pretty-printed error body in the message", async () => {
		const errors = { 0: { name: { _errors: [{ code: "APPLICATION_COMMAND_INVALID_NAME", message: "Bad name" }] } } };
		fetchMock.mockResolvedValue(
			Response.json({ message: "Invalid Form Body", code: 50035, errors }, { status: 400, statusText: "Bad Request" })
		);

		const error = await registerCommands({
			commands: getCommandBodies(),
			applicationId: "app-id",
			token: TOKEN,
			guildId: "guild-id",
		}).catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(Error);
		const lines = (error as Error).message.split("\n");
		expect(lines[0]).toBe("Discord rejected the command registration: 400 Bad Request");
		expect(lines[1]).toBe(`PUT ${API}/applications/app-id/guilds/guild-id/commands`);
		expect(lines.slice(2).join("\n")).toBe(
			JSON.stringify({ message: "Invalid Form Body", code: 50035, errors }, null, 2)
		);
	});

	it("passes a non-JSON error body through as it came", async () => {
		fetchMock.mockResolvedValue(new Response("upstream timeout", { status: 504, statusText: "Gateway Timeout" }));

		await expect(
			registerCommands({ commands: getCommandBodies(), applicationId: "app-id", token: TOKEN })
		).rejects.toThrow(/\nupstream timeout$/);
	});
});

describe("commandsEndpoint", () => {
	it("points at the server's commands when given a guild id", () => {
		expect(commandsEndpoint("app-id", "guild-id")).toBe(`${API}/applications/app-id/guilds/guild-id/commands`);
	});

	it("points at the global commands when given no guild id", () => {
		expect(commandsEndpoint("app-id")).toBe(`${API}/applications/app-id/commands`);
	});
});

describe("describePermissions", () => {
	it("reads a missing value as open to everyone", () => {
		expect(describePermissions(undefined)).toBe("everyone (no default restriction)");
		expect(describePermissions(null)).toBe("everyone (no default restriction)");
	});

	it("reads 0 as administrators only", () => {
		expect(describePermissions("0")).toBe("0 (administrators only)");
	});

	it("names each permission in the bit set", () => {
		const value = String(PermissionFlagsBits.KickMembers | PermissionFlagsBits.BanMembers);

		expect(describePermissions(value)).toBe(`${value} (KickMembers, BanMembers)`);
	});
});

describe("summarizeCommandBody", () => {
	it("summarizes a slash command", () => {
		expect(summarizeCommandBody(Commands.Ping.command.toJSON())).toBe(
			"/ping - Replies with Pong! [ChatInput, 0 option(s)]"
		);
	});

	it("shows a context menu command without a slash", () => {
		expect(summarizeCommandBody({ name: "Report", type: ApplicationCommandType.Message })).toBe(
			"Report [Message, 0 option(s)]"
		);
	});

	it("counts the options", () => {
		const option = { type: ApplicationCommandOptionType.String, name: "text", description: "Some text" } as const;

		expect(summarizeCommandBody({ name: "echo", description: "Echoes", options: [option, option] })).toBe(
			"/echo - Echoes [ChatInput, 2 option(s)]"
		);
	});

	it("counts an undefined options list as no options", () => {
		expect(summarizeCommandBody({ name: "echo", description: "Echoes", options: undefined })).toBe(
			"/echo - Echoes [ChatInput, 0 option(s)]"
		);
	});
});

describe("describeCommand", () => {
	const base: APIApplicationCommand = {
		id: "111",
		application_id: "app-id",
		version: "222",
		type: ApplicationCommandType.ChatInput,
		name: "ping",
		description: "Replies with Pong!",
		default_member_permissions: null,
	};

	it("lists every detail of a plain command", () => {
		expect(describeCommand({ ...base, guild_id: "guild-id" })).toEqual([
			"  /ping",
			"      id:           111",
			"      version:      222",
			"      type:         ChatInput (1)",
			"      description:  Replies with Pong!",
			"      scope:        server guild-id",
			"      contexts:     not set (Discord default)",
			"      installs:     not set (Discord default)",
			"      permissions:  everyone (no default restriction)",
			"      nsfw:         no",
			"      options:      none",
		]);
	});

	it("lists contexts, installs, locales and nested options", () => {
		const lines = describeCommand({
			...base,
			contexts: [InteractionContextType.Guild, InteractionContextType.BotDM],
			integration_types: [ApplicationIntegrationType.GuildInstall],
			nsfw: true,
			name_localizations: { de: "ping" },
			description_localizations: { fr: "Répond avec Pong !" },
			options: [
				{
					type: ApplicationCommandOptionType.Subcommand,
					name: "roll",
					description: "Rolls a die",
					options: [
						{
							type: ApplicationCommandOptionType.Integer,
							name: "sides",
							description: "How many sides",
							required: true,
							min_value: 2,
							choices: [
								{ name: "d6", value: 6 },
								{ name: "d20", value: 20 },
							],
						},
					],
				},
			],
		});

		expect(lines).toContain("      scope:        global");
		expect(lines).toContain("      contexts:     Guild (0), BotDM (1)");
		expect(lines).toContain("      installs:     GuildInstall (0)");
		expect(lines).toContain("      nsfw:         yes");
		expect(lines).toContain("      localized in: de, fr");
		expect(lines.slice(-4)).toEqual([
			"      options:      1",
			"        - roll [Subcommand]: Rolls a die",
			"          - sides [Integer, required, min 2]: How many sides",
			"            choices: d6 = 6, d20 = 20",
		]);
	});

	it("lists every option trait", () => {
		const lines = describeCommand({
			...base,
			options: [
				{
					type: ApplicationCommandOptionType.Number,
					name: "amount",
					description: "How much",
					autocomplete: true,
					max_value: 10,
				},
				{
					type: ApplicationCommandOptionType.String,
					name: "text",
					description: "Some text",
					min_length: 1,
					max_length: 100,
				},
			],
		});

		expect(lines.slice(-2)).toEqual([
			"        - amount [Number, autocomplete, max 10]: How much",
			"        - text [String, min length 1, max length 100]: Some text",
		]);
	});

	it("shows a context menu command without a slash or a description", () => {
		const lines = describeCommand({ ...base, type: ApplicationCommandType.User, name: "Profile", description: "" });

		expect(lines[0]).toBe("  Profile");
		expect(lines).toContain("      type:         User (2)");
		expect(lines.some((line) => line.includes("description:"))).toBe(false);
	});

	it("names an enum value it does not know Unknown", () => {
		expect(describeCommand({ ...base, contexts: [99 as InteractionContextType] })).toContain(
			"      contexts:     Unknown (99)"
		);
	});
});

describe("main", () => {
	/** Everything `main` printed, one line per `console.info` call. */
	function output(consoleInfo: { mock: { calls: unknown[][] } }) {
		return consoleInfo.mock.calls.map((args) => args.join(" "));
	}

	it("registers every command for the development app in the test server by default and reports it in detail", async () => {
		respondWithSentCommands();
		const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});

		await main([], { DISCORD_APP_TOKEN: TOKEN });

		const endpoint = `${API}/applications/${DEVELOPMENT_APP_ID}/guilds/${DISCORD_APP_TEST_SERVER_ID}/commands`;
		expect(sentRequest().url).toBe(endpoint);

		const lines = output(consoleInfo);
		expect(lines).toContain(`  Application:  ${DEVELOPMENT_APP_ID} (development)`);
		expect(lines).toContain(`  Scope:        test server ${DISCORD_APP_TEST_SERVER_ID}`);
		expect(lines).toContain(`  Endpoint:     PUT ${endpoint}`);
		expect(lines).toContain("  Token:        DISCORD_APP_TOKEN is set");
		expect(lines).toContain("  /ping - Replies with Pong! [ChatInput, 0 option(s)]");
		expect(lines).toContainEqual(
			expect.stringMatching(
				new RegExp(
					`^Discord accepted the registration in \\d+ ms and now holds ${expectedBodies.length} command\\(s\\) in the test server ${DISCORD_APP_TEST_SERVER_ID}:$`
				)
			)
		);
		expect(lines).toContain("  /ping");
		expect(lines).toContain("      id:           1");
	});

	it("never prints the token", async () => {
		respondWithSentCommands();
		const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});

		await main([], { DISCORD_APP_TOKEN: TOKEN });

		expect(output(consoleInfo).join("\n")).not.toContain(TOKEN);
	});

	it("registers globally with --global", async () => {
		respondWithSentCommands();
		const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});

		await main(["--global"], { DISCORD_APP_TOKEN: TOKEN });

		expect(sentRequest().url).toBe(`${API}/applications/${DEVELOPMENT_APP_ID}/commands`);
		expect(output(consoleInfo)).toContain("  Scope:        global (every server and DM)");
	});

	it("registers for the production app with --mode production", async () => {
		respondWithSentCommands();
		const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});

		await main(["--mode", "production"], { DISCORD_APP_TOKEN: PRODUCTION_TOKEN });

		expect(sentRequest().url).toBe(
			`${API}/applications/${PRODUCTION_APP_ID}/guilds/${DISCORD_APP_TEST_SERVER_ID}/commands`
		);
		expect(output(consoleInfo)).toContain(`  Application:  ${PRODUCTION_APP_ID} (production)`);
	});

	it("reports the missing token, then fails before calling Discord", async () => {
		const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});

		await expect(main([], {})).rejects.toThrow("DISCORD_APP_TOKEN is not set");
		expect(output(consoleInfo)).toContain("  Token:        DISCORD_APP_TOKEN is missing");
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe("with a .env file", () => {
	let dir: string;
	let envFile: string;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "register-commands-"));
		envFile = join(dir, ".env.local");
		writeFileSync(envFile, `DISCORD_APP_TOKEN=${TOKEN}\nFROM_FILE=file\n`);
	});

	afterEach(() => {
		rmSync(dir, { recursive: true, force: true });
	});

	describe("loadEnv", () => {
		it("adds the file's variables to the environment", () => {
			const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});

			expect(loadEnv(envFile, { OTHER: "other" })).toEqual({
				DISCORD_APP_TOKEN: TOKEN,
				FROM_FILE: "file",
				OTHER: "other",
			});
			expect(consoleInfo).toHaveBeenCalledWith(`Loaded environment variables from ${envFile}`);
		});

		it("keeps a variable the environment already sets", () => {
			vi.spyOn(console, "info").mockImplementation(() => {});

			expect(loadEnv(envFile, { FROM_FILE: "process" })).toMatchObject({ FROM_FILE: "process" });
		});

		it("uses the environment alone when there is no file", () => {
			const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});
			const missing = join(dir, "missing.env");
			const env = { OTHER: "other" };

			expect(loadEnv(missing, env)).toBe(env);
			expect(consoleInfo).toHaveBeenCalledWith(`No .env file at ${missing}; using the process environment only.`);
		});

		it("throws when a required file is missing", () => {
			const missing = join(dir, "missing.env");

			expect(() => loadEnv(missing, {}, true)).toThrow(`No .env file at ${missing}. Check the --env-file path.`);
		});
	});

	describe("cli", () => {
		/** Writes a `.env.production` holding the production token into the temp directory. */
		function writeProductionEnvFile() {
			const productionFile = join(dir, ".env.production");
			writeFileSync(productionFile, `DISCORD_APP_TOKEN=${PRODUCTION_TOKEN}\n`);
			return productionFile;
		}

		it("registers the development app with the token from .env.local and exits 0", async () => {
			respondWithSentCommands();
			const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});

			expect(await cli([], {}, dir)).toBe(0);
			expect(sentRequest().headers.get("authorization")).toBe(`Bot ${TOKEN}`);
			expect(sentRequest().url).toContain(`/applications/${DEVELOPMENT_APP_ID}/`);
			expect(consoleInfo).toHaveBeenCalledWith(`Loaded environment variables from ${envFile}`);
		});

		it("registers the production app with the token from .env.production in production mode", async () => {
			respondWithSentCommands();
			const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});
			const productionFile = writeProductionEnvFile();

			expect(await cli(["--mode", "production", "--global"], {}, dir)).toBe(0);
			expect(sentRequest().headers.get("authorization")).toBe(`Bot ${PRODUCTION_TOKEN}`);
			expect(sentRequest().url).toBe(`${API}/applications/${PRODUCTION_APP_ID}/commands`);
			expect(consoleInfo).toHaveBeenCalledWith(`Loaded environment variables from ${productionFile}`);
		});

		it("reads the file --env-file names instead of the mode's file", async () => {
			respondWithSentCommands();
			const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});
			const productionFile = writeProductionEnvFile();

			expect(await cli(["--env-file", productionFile], {}, dir)).toBe(0);
			expect(sentRequest().headers.get("authorization")).toBe(`Bot ${PRODUCTION_TOKEN}`);
			expect(sentRequest().url).toContain(`/applications/${DEVELOPMENT_APP_ID}/`);
			expect(consoleInfo).toHaveBeenCalledWith(`Loaded environment variables from ${productionFile}`);
		});

		it("resolves a relative --env-file path from the working directory", async () => {
			respondWithSentCommands();
			vi.spyOn(console, "info").mockImplementation(() => {});
			vi.spyOn(process, "cwd").mockReturnValue(dir);
			writeProductionEnvFile();

			expect(await cli(["--env-file", ".env.production"], {}, join(dir, "unused"))).toBe(0);
			expect(sentRequest().headers.get("authorization")).toBe(`Bot ${PRODUCTION_TOKEN}`);
		});

		it("fails without calling Discord when the --env-file file is missing", async () => {
			const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
			const missing = join(dir, "missing.env");

			expect(await cli(["--env-file", missing], {}, dir)).toBe(1);
			expect(consoleError).toHaveBeenLastCalledWith(`No .env file at ${missing}. Check the --env-file path.`);
			expect(fetchMock).not.toHaveBeenCalled();
		});

		it("fails without calling Discord on an unknown mode", async () => {
			const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

			expect(await cli(["--mode", "prod"], {}, dir)).toBe(1);
			expect(consoleError).toHaveBeenLastCalledWith(`Unknown mode "prod". Use development or production.`);
			expect(fetchMock).not.toHaveBeenCalled();
		});

		it("fails on --env-file without a path", async () => {
			vi.spyOn(console, "error").mockImplementation(() => {});

			expect(await cli(["--env-file"], {}, dir)).toBe(1);
			expect(fetchMock).not.toHaveBeenCalled();
		});

		it("prints the error message and exits 1 when registration fails", async () => {
			vi.spyOn(console, "info").mockImplementation(() => {});
			const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

			expect(await cli([], {}, join(dir, "empty"))).toBe(1);
			expect(consoleError).toHaveBeenLastCalledWith(
				"DISCORD_APP_TOKEN is not set. Add it to the mode's .env file (.env.local or .env.production), the --env-file file or the environment."
			);
		});

		it("prints a thrown value that is not an Error as it is", async () => {
			fetchMock.mockRejectedValue("network down");
			vi.spyOn(console, "info").mockImplementation(() => {});
			const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

			expect(await cli([], {}, dir)).toBe(1);
			expect(consoleError).toHaveBeenLastCalledWith("network down");
		});
	});
});
