import features from "./features/index.ts";
import factory from "./init.ts";

const Discord = factory
	.discord({
		discordEnv: (env) => ({
			TOKEN: env?.DISCORD_BOT_TOKEN,
			APPLICATION_ID: env?.DISCORD_APP_ID,
			PUBLIC_KEY: env?.DISCORD_APP_PUBLIC_KEY,
		}),
	})
	.loader([...features]);

export default Discord;
