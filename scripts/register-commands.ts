import { pathToFileURL } from "node:url";
import { register } from "discord-hono";
import type { APIApplicationCommand } from "discord-api-types/v10";
import factory from "../src/Discord/app/init";
import Commands from "../src/Discord/app/Commands";

function describeCommand(command: APIApplicationCommand): string {
	const options = command.options ?? [];
	const lines = [`  /${command.name} (id: ${command.id})`, `    ${command.description}`];

	for (const option of options) {
		const required = "required" in option && option.required ? " [required]" : "";
		lines.push(`    - ${option.name}${required}: ${option.description}`);
	}

	return lines.join("\n");
}

export async function main(): Promise<void> {
	const guildId = process.env.DISCORD_GUILD_ID;
	const scope = guildId ? `guild ${guildId}` : "global";

	const res = await register(
		factory.getCommands(Object.values(Commands)),
		process.env.DISCORD_APP_ID,
		process.env.DISCORD_APP_TOKEN,
		guildId,
		{ silent: true },
	);

	if (!res.ok) {
		console.error(`❌ Failed to register commands (${scope}): HTTP ${res.status} ${res.statusText}`);
		console.error(await res.text());
		process.exitCode = 1;
		return;
	}

	const registered = (await res.json()) as APIApplicationCommand[];

	console.info(`✅ Registered ${registered.length} command(s) to ${scope}:`);
	for (const command of registered) {
		console.info(describeCommand(command));
	}
}

/** Runs the registration and reports any unexpected failure as a non-zero exit code. */
export function run(): Promise<void> {
	return main().catch((error: unknown) => {
		console.error(error);
		process.exitCode = 1;
	});
}

// Run only when executed directly, so the spec can import the functions without side effects.
/* v8 ignore start -- only runs when launched from the command line; tests call run() instead */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	void run();
}
/* v8 ignore stop */
