import factory from "./init";
import Commands from "./Commands";

const Discord = factory
	.discord({
		discordEnv: (env) => ({
			PUBLIC_KEY: env?.DISCORD_APP_PUBLIC_KEY,
			TOKEN: env?.DISCORD_APP_TOKEN,
			APPLICATION_ID: env?.DISCORD_APP_ID,
		}),
	})
	.loader(Object.values(Commands));

export default Discord;
