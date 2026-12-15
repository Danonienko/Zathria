/**
 * Registers the Discord App's slash commands with Discord.
 *
 * `--mode` picks the app, from `DISCORD_APPS` in `discord.config.ts`: `development` (the default, the local bot) or
 * `production` (the production bot).
 *
 * By default the commands go to the test server (`DISCORD_APP_TEST_SERVER_ID`), where changes show up at once. Pass
 * `--global` to register them for every server and DM instead.
 *
 * Registration is a bulk overwrite: any command not in `src/discord/app/commands/index.ts` is deleted from that scope.
 *
 * The token (`DISCORD_APP_TOKEN`) comes from the environment, or from the mode's `.env` file in the project root:
 * `.env.local` for development, `.env.production` for production. Pass `--env-file <path>` to read another file
 * instead. A relative path is resolved from the working directory, which under `npm run` is the project root.
 *
 * The output is verbose: what is sent and where, then every command as Discord stored it.
 *
 * Usage: `npm run register-commands [-- [--mode development|production] [--global] [--env-file <path>]]`
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs, parseEnv } from "node:util";

import {
	type APIApplicationCommand,
	type APIApplicationCommandOption,
	ApplicationCommandOptionType,
	ApplicationCommandType,
	ApplicationIntegrationType,
	InteractionContextType,
	PermissionFlagsBits,
	type RESTPostAPIApplicationCommandsJSONBody,
	type RESTPutAPIApplicationCommandsResult,
	RouteBases,
	Routes,
} from "discord-api-types/v10";
import { register } from "discord-hono";

import Commands from "#discord/app/commands/index.ts";

import { DISCORD_APP_TEST_SERVER_ID, DISCORD_APPS, type DiscordAppMode } from "../discord.config.ts";

type CommandBody = Parameters<typeof register>[0][number];

/** The `.env` file each mode reads by default, relative to the project root. */
export const DEFAULT_ENV_FILES: Record<DiscordAppMode, string> = {
	development: ".env.local",
	production: ".env.production",
};

function isDiscordAppMode(mode: string): mode is DiscordAppMode {
	return Object.hasOwn(DISCORD_APPS, mode);
}

export interface RegisterCommandsOptions {
	commands: CommandBody[];
	applicationId: string;
	token: string | undefined;
	/** Register in this server only. Omit to register globally. */
	guildId?: string;
}

/** Reads the CLI arguments. Throws on an unknown flag or mode, or on `--mode` or `--env-file` without a value. */
export function parseCliArgs(args: string[]) {
	const { values } = parseArgs({
		args,
		options: {
			mode: { type: "string", default: "development" },
			global: { type: "boolean", default: false },
			"env-file": { type: "string" },
		},
		strict: true,
	});
	const { mode } = values;
	if (!isDiscordAppMode(mode)) {
		throw new Error(`Unknown mode "${mode}". Use ${Object.keys(DISCORD_APPS).join(" or ")}.`);
	}
	return { mode, global: values.global, envFile: values["env-file"] };
}

/** The command definitions of every command in the barrel, in the shape Discord's API takes. */
export function getCommandBodies(commands: Record<string, { command: CommandBody }> = Commands): CommandBody[] {
	return Object.values(commands).map(({ command }) => command);
}

/** The URL that a bulk overwrite of the app's commands in one scope (one server, or global) is sent to. */
export function commandsEndpoint(applicationId: string, guildId?: string) {
	const route = guildId
		? Routes.applicationGuildCommands(applicationId, guildId)
		: Routes.applicationCommands(applicationId);
	return `${RouteBases.api}${route}`;
}

/** A response body as indented JSON, or as it came if it is not JSON. */
function prettyBody(text: string) {
	try {
		return JSON.stringify(JSON.parse(text), null, 2);
	} catch {
		return text;
	}
}

/**
 * Overwrites the app's commands in one scope (one server, or global) with `commands`.
 *
 * @returns The commands as Discord stored them.
 */
export async function registerCommands({
	commands,
	applicationId,
	token,
	guildId,
}: RegisterCommandsOptions): Promise<RESTPutAPIApplicationCommandsResult> {
	if (!token) {
		throw new Error(
			"DISCORD_APP_TOKEN is not set. Add it to the mode's .env file (.env.local or .env.production), the --env-file file or the environment."
		);
	}

	const res = await register(commands, applicationId, token, guildId, { silent: true });
	if (!res.ok) {
		throw new Error(
			[
				`Discord rejected the command registration: ${res.status} ${res.statusText}`,
				`PUT ${commandsEndpoint(applicationId, guildId)}`,
				prettyBody(await res.text()),
			].join("\n")
		);
	}

	return (await res.json()) as RESTPutAPIApplicationCommandsResult;
}

// --- Output formatting ---

const LABEL_WIDTH = 14;
const DETAIL_INDENT = "      ";

/** One `label: value` line, with the values lined up. */
function field(label: string, value: string, indent = DETAIL_INDENT) {
	return `${indent}${`${label}:`.padEnd(LABEL_WIDTH)}${value}`;
}

/** How a user invokes the command: `/name` for slash commands, the bare name for context menu commands. */
function invocation(name: string, type: ApplicationCommandType = ApplicationCommandType.ChatInput) {
	return type === ApplicationCommandType.ChatInput ? `/${name}` : name;
}

/** A list of enum values by name and number, such as `Guild (0), BotDM (1)`. */
function enumList(values: readonly number[] | null | undefined, nameOf: (value: number) => string | undefined) {
	if (!values?.length) {
		return "not set (Discord default)";
	}
	return values.map((value) => `${nameOf(value) ?? "Unknown"} (${value})`).join(", ");
}

/** A `default_member_permissions` bit set, with the permission names it holds. */
export function describePermissions(value: string | null | undefined) {
	if (value === null || value === undefined) {
		return "everyone (no default restriction)";
	}
	const bits = BigInt(value);
	if (bits === 0n) {
		return "0 (administrators only)";
	}
	const names = Object.entries(PermissionFlagsBits)
		.filter(([, bit]) => (bits & bit) === bit)
		.map(([name]) => name);
	return `${value} (${names.join(", ")})`;
}

/** One line per option, with sub-options (of subcommands and groups) nested below their parent. */
function describeOptions(options: readonly APIApplicationCommandOption[], indent: string): string[] {
	return options.flatMap((option) => {
		const traits: string[] = [ApplicationCommandOptionType[option.type]];
		if ("required" in option && option.required) traits.push("required");
		if ("autocomplete" in option && option.autocomplete) traits.push("autocomplete");
		if ("min_value" in option && option.min_value !== undefined) traits.push(`min ${option.min_value}`);
		if ("max_value" in option && option.max_value !== undefined) traits.push(`max ${option.max_value}`);
		if ("min_length" in option && option.min_length !== undefined) traits.push(`min length ${option.min_length}`);
		if ("max_length" in option && option.max_length !== undefined) traits.push(`max length ${option.max_length}`);

		const lines = [`${indent}- ${option.name} [${traits.join(", ")}]: ${option.description}`];
		if ("choices" in option && option.choices?.length) {
			const choices = option.choices.map((choice) => `${choice.name} = ${JSON.stringify(choice.value)}`);
			lines.push(`${indent}  choices: ${choices.join(", ")}`);
		}
		if ("options" in option && option.options?.length) {
			lines.push(...describeOptions(option.options, `${indent}  `));
		}
		return lines;
	});
}

/** A one-line summary of a command about to be sent. */
export function summarizeCommandBody(body: RESTPostAPIApplicationCommandsJSONBody) {
	const type = body.type ?? ApplicationCommandType.ChatInput;
	const optionCount = "options" in body ? (body.options?.length ?? 0) : 0;
	const description = "description" in body && body.description ? ` - ${body.description}` : "";
	return `${invocation(body.name, type)}${description} [${ApplicationCommandType[type]}, ${optionCount} option(s)]`;
}

/** Every detail of a command as Discord stored it, one line each. */
export function describeCommand(command: APIApplicationCommand): string[] {
	const lines = [
		`  ${invocation(command.name, command.type)}`,
		field("id", command.id),
		field("version", command.version),
		field("type", `${ApplicationCommandType[command.type]} (${command.type})`),
	];
	if (command.description) {
		lines.push(field("description", command.description));
	}
	lines.push(
		field("scope", command.guild_id ? `server ${command.guild_id}` : "global"),
		field(
			"contexts",
			enumList(command.contexts, (value) => InteractionContextType[value])
		),
		field(
			"installs",
			enumList(command.integration_types, (value) => ApplicationIntegrationType[value])
		),
		field("permissions", describePermissions(command.default_member_permissions)),
		field("nsfw", command.nsfw ? "yes" : "no")
	);

	const locales = new Set([
		...Object.keys(command.name_localizations ?? {}),
		...Object.keys(command.description_localizations ?? {}),
	]);
	if (locales.size > 0) {
		lines.push(field("localized in", [...locales].join(", ")));
	}

	if (command.options?.length) {
		lines.push(
			field("options", String(command.options.length)),
			...describeOptions(command.options, `${DETAIL_INDENT}  `)
		);
	} else {
		lines.push(field("options", "none"));
	}
	return lines;
}

// --- CLI ---

/** The CLI entry: registers every command and reports, in detail, what was sent and what Discord stored. */
export async function main(args: string[], env: NodeJS.ProcessEnv) {
	const { mode, global } = parseCliArgs(args);
	const applicationId = DISCORD_APPS[mode].id;
	const guildId = global ? undefined : DISCORD_APP_TEST_SERVER_ID;
	const scope = guildId ? `test server ${guildId}` : "global (every server and DM)";
	const commands = getCommandBodies();
	const bodies = JSON.parse(JSON.stringify(commands)) as RESTPostAPIApplicationCommandsJSONBody[];

	console.info("Registering Discord application commands");
	console.info(field("Application", `${applicationId} (${mode})`, "  "));
	console.info(field("Scope", scope, "  "));
	console.info(field("Endpoint", `PUT ${commandsEndpoint(applicationId, guildId)}`, "  "));
	console.info(
		field("Token", env.DISCORD_APP_TOKEN ? "DISCORD_APP_TOKEN is set" : "DISCORD_APP_TOKEN is missing", "  ")
	);
	console.info("");
	console.info(
		`Sending ${bodies.length} command(s). This replaces every command in the scope; any not listed is deleted.`
	);
	for (const body of bodies) {
		console.info(`  ${summarizeCommandBody(body)}`);
	}
	console.info("");

	const started = performance.now();
	const registered = await registerCommands({
		commands,
		applicationId,
		token: env.DISCORD_APP_TOKEN,
		guildId,
	});
	const elapsed = Math.round(performance.now() - started);

	console.info(
		`Discord accepted the registration in ${elapsed} ms and now holds ${registered.length} command(s) in the ${scope}:`
	);
	for (const command of registered) {
		console.info("");
		for (const line of describeCommand(command)) {
			console.info(line);
		}
	}
}

/**
 * The environment the CLI runs with: `env`, plus every variable in the `.env` file at `envFile` that `env` does not
 * already set (the same precedence as `process.loadEnvFile`).
 *
 * A missing file is skipped, unless `required` is set: then it throws, so a mistyped `--env-file` path never falls back
 * to the process environment unnoticed.
 */
export function loadEnv(envFile: string, env: NodeJS.ProcessEnv, required = false): NodeJS.ProcessEnv {
	if (!existsSync(envFile)) {
		if (required) {
			throw new Error(`No .env file at ${envFile}. Check the --env-file path.`);
		}
		console.info(`No .env file at ${envFile}; using the process environment only.`);
		return env;
	}
	const merged = { ...parseEnv(readFileSync(envFile, "utf8")), ...env };
	console.info(`Loaded environment variables from ${envFile}`);
	return merged;
}

/**
 * Loads the `.env` file (the one `--env-file` names, else the mode's file in `rootDir`), runs `main` and prints any
 * failure.
 *
 * @returns The process exit code.
 */
export async function cli(args: string[], env: NodeJS.ProcessEnv, rootDir: string): Promise<number> {
	try {
		const { mode, envFile } = parseCliArgs(args);
		await main(
			args,
			envFile === undefined
				? loadEnv(join(rootDir, DEFAULT_ENV_FILES[mode]), env)
				: loadEnv(resolve(envFile), env, true)
		);
		return 0;
	} catch (error) {
		console.error("");
		console.error(error instanceof Error ? error.message : error);
		return 1;
	}
}

// Runs only when the script is the entry point, which it never is under test.
/* istanbul ignore if -- @preserve */
if (import.meta.main) {
	process.exitCode = await cli(process.argv.slice(2), process.env, join(import.meta.dirname, ".."));
}
