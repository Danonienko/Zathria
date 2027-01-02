import { ChannelType, SelectMenuDefaultValueType } from "discord-api-types/v10";
import { makeActionRow, makeChannelSelect, makeContainer, makeTextDisplay } from "discord-hono";

import factory from "#discord/init.ts";

import { setBossResultsChannel } from "./database.ts";

export interface BotConfig {
	readonly BossResultsChannel?: string;
}

const bossResultsChannelSelect = makeChannelSelect("bossResultsChannel").channel_types([ChannelType.GuildText]);

export function renderConfigPanel(config: BotConfig) {
	return makeContainer([
		makeTextDisplay("# Bot Config"),
		makeTextDisplay("### Boss Results Channel"),
		makeTextDisplay("Where to post boss results"),
		makeActionRow([
			bossResultsChannelSelect
				.clone()
				.default_values(
					config.BossResultsChannel ? [{ id: config.BossResultsChannel, type: SelectMenuDefaultValueType.Channel }] : []
				),
		]),
	]);
}

export default [
	factory.component(bossResultsChannelSelect, async (c) => {
		const guild_id = c.interaction.guild_id;
		const [channelId] = c.interaction.data.values;
		if (!guild_id || !channelId) return c.flags("EPHEMERAL").res("Pick a channel in a server");

		try {
			await setBossResultsChannel(c.env.DATABASE, guild_id, channelId);
		} catch (error) {
			console.error(error);
			return c.flags("EPHEMERAL").res("There was an error saving the channel. Contact the bot developer.");
		}

		return c
			.update()
			.flags("EPHEMERAL", "IS_COMPONENTS_V2")
			.res({
				components: [renderConfigPanel({ BossResultsChannel: channelId })],
			});
	}),
] as const;
