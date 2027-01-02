import { makeBooleanOption, makeIntegerOption, makeSlashCommand } from "discord-hono";

import factory from "#discord/init.ts";

import { getDefenderData } from "./datastore.ts";

const command = factory.command(
	makeSlashCommand("defender", "Fetch Defender's data from Defend the Statue experience").options([
		makeIntegerOption("roblox_id", "The Roblox ID of the Defender").required(true).min_value(1),
		makeBooleanOption("ephemeral", "Show the message only for yourself"),
	]),

	(c) => {
		if (c.var.ephemeral) c.flags("EPHEMERAL");

		return c.resDefer(async (c) => {
			let defender;
			try {
				defender = await getDefenderData(c.var.roblox_id.toString(), {
					openCloudKey: c.env.ROBLOX_OPEN_CLOUD_KEY,
					dataStoreName: c.env.ROBLOX_DATASTORE_NAME,
					universeId: c.env.ROBLOX_UNIVERSE_ID,
				});
			} catch (error) {
				console.error(error);
				return c.followup("There was an error querying Roblox data store for the defender data");
			}

			if (defender === null) return c.followup("There is no defender data for selected user");

			console.log(JSON.stringify(defender));
			return c.followup("Data found");
		});
	}
);

export default command;
