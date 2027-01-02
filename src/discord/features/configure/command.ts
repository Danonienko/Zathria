import { PermissionFlagsBits } from "discord-api-types/v10";
import { makeSlashCommand } from "discord-hono";

import factory from "#discord/init.ts";

import { renderConfigPanel } from "./configPanel.ts";
import { getBossResultsChannelId } from "./database.ts";

export default factory.command(
	makeSlashCommand("configure", "Change bot configuration").default_member_permissions(
		PermissionFlagsBits.ManageGuild.toString()
	),

	async (c) =>
		c.flags("EPHEMERAL").resDefer(async (c) => {
			const guild_id = c.interaction.guild_id;
			if (!guild_id) return c.flags("EPHEMERAL").followup("Run this command in a server");

			let channelId: string | null;
			try {
				channelId = await getBossResultsChannelId(c.env.DATABASE, guild_id);
			} catch (error) {
				console.error(error);
				return c.flags("EPHEMERAL").followup("There was an error retrieving config. Contact bot developer");
			}

			return c
				.flags("EPHEMERAL", "IS_COMPONENTS_V2")
				.followup({ components: [renderConfigPanel({ BossResultsChannel: channelId ?? undefined })] });
		})
);
