import { register } from "discord-hono";
import type { APIApplicationCommand } from "discord-api-types/v10";
import factory from "../src/Discord/init";
import Commands from "../src/Discord/Commands";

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

main().catch((error: unknown) => {
	console.error(error);
	process.exitCode = 1;
});
