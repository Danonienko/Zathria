import assert from "node:assert";
import { parseArgs } from "node:util";

import { register } from "discord-hono";

import features from "#discord/features/index.ts";
import factory from "#discord/init.ts";

import type { DiscordApp } from "../discord.config.ts";
import discordConfig from "../discord.config.ts";

const TOKEN_VARIABLE = "DISCORD_BOT_TOKEN";

function parseCliArgs() {
	const { values } = parseArgs({
		strict: true,
		options: {
			mode: { type: "string" },
			guild: { type: "string" },
		},
	});

	return values;
}

function parseEnv() {
	const token = process.env[TOKEN_VARIABLE];
	assert(token, `${TOKEN_VARIABLE} is either missing or empty`);

	return {
		token,
	};
}

function getApp(mode: string): DiscordApp {
	const app: DiscordApp | undefined = discordConfig.apps[mode as keyof typeof discordConfig.apps];
	assert(app, `App "${mode}" not found`);
	return app;
}

export async function registerCommands(): Promise<number> {
	try {
		const args = parseCliArgs();
		assert(args.mode, "--mode must be supplied.");
		assert(args.guild, "--guild must be supplied. Registering commands globally is not allowed.");

		const env = parseEnv();
		const app = getApp(args.mode);

		const response = await register(factory.getCommands([...features]), app.id, env.token, args.guild, {
			silent: false,
		});
		const body = await response.text();

		if (!response.ok) throw new Error(body);

		console.log(JSON.parse(body));
		return 0;
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		return 1;
	}
}

// The tests run this line in a child process, which coverage does not count.
/* istanbul ignore if -- @preserve */
if (import.meta.main) process.exitCode = await registerCommands();
