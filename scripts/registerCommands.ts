import { parseArgs } from "node:util";

import { register } from "discord-hono";

import Commands from "#discord/commands/index.ts";
import factory from "#discord/init.ts";

import discordConfig from "../discord.config.ts";

type Mode = "development" | "production";

interface ParsedArgs {
	readonly mode: Mode;
	readonly guild?: string;
	readonly global: boolean;
}

const TOKEN_VARIABLE = "DISCORD_BOT_TOKEN";

function parseCliArgs(): ParsedArgs {
	const { values } = parseArgs({
		strict: true,
		options: {
			mode: { type: "string" },
			guild: { type: "string" },
			global: { type: "boolean", default: false },
		},
	});

	let mode: Mode | undefined;
	if (values.mode === "development" || values.mode === "production") mode = values.mode;
	if (!mode) throw new Error("Invalid mode. --mode must be 'development' or 'production'");

	if (!values.guild && !values.global) throw new Error("--guild must be provided if --global is omitted");
	if (values.guild && values.global)
		console.warn(
			"Both --guild and --global were given; registering to the guild only. To register globally, omit --guild"
		);

	return {
		global: values.global,
		mode: mode,
		guild: values.guild,
	};
}

function readBotToken(): string {
	const token = process.env[TOKEN_VARIABLE];
	if (!token) throw new Error(`Variable ${TOKEN_VARIABLE} is empty or missing`);
	return token;
}

function getAppId(mode: Mode): string {
	return discordConfig.apps[mode].id;
}

export default async function registerCommands(): Promise<number> {
	const args = parseCliArgs();
	const appId = getAppId(args.mode);
	const token = readBotToken();
	const commands = factory.getCommands(Object.values(Commands));

	const response = await register(commands, appId, token, args.guild, { silent: false });
	const body = await response.text();

	if (!response.ok) return 1;

	const parsed = JSON.parse(body);
	console.log(parsed);
	return 0;
}

// Covered by the "process exit code" tests, which run in a child process that coverage cannot track.
/* istanbul ignore if -- @preserve */
if (import.meta.main) process.exitCode = await registerCommands();
