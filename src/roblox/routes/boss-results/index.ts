import { createRoute, z } from "@hono/zod-openapi";
import { createRest } from "discord-hono";
import { StatusCodes } from "http-status-codes";

import createRouter, { ValidationErrorSchema } from "#lib/createRouter.ts";
import { getBossResultsChannels } from "#lib/database.ts";
import BossResultsSchema from "#roblox/schemas/BossResultSchema.ts";

import { buildBossResultsEmbed } from "./Builders.ts";

const bossResults = createRouter();

const postBossResults = createRoute({
	method: "post",
	path: "/boss-results",
	summary: "Post boss results to Discord",
	description:
		"Call this once when a boss fight ends. Sends the results to the boss results channel of every Discord server that has set one with `/configure`. Do not retry after a `200`, even if `failed` is above 0: channels that already received the results would get them again.",
	security: [{ RobloxApiKey: [] }],
	request: {
		body: {
			content: { "application/json": { schema: BossResultsSchema } },
			required: true,
		},
	},

	responses: {
		[StatusCodes.OK]: {
			description:
				"The boss results were processed. `sent` and `failed` count the Discord channels that did and did not receive them. Both are 0 when no channels are configured.",
			content: {
				"application/json": {
					schema: z.object({
						message: z.string(),
						sent: z.number().int(),
						failed: z.number().int(),
					}),
				},
			},
		},

		[StatusCodes.UNPROCESSABLE_ENTITY]: {
			description:
				"The request body does not match the schema. `issues` lists each invalid field and what is wrong with it.",
			content: {
				"application/json": {
					schema: ValidationErrorSchema,
				},
			},
		},

		[StatusCodes.INTERNAL_SERVER_ERROR]: {
			description: "The configured channels could not be read from the database, so nothing was sent to Discord.",
			content: {
				"application/json": {
					schema: z.object({
						message: z.string(),
					}),
				},
			},
		},

		[StatusCodes.BAD_REQUEST]: {
			description: "The request body is not valid JSON, or the `Authorization` header is not `Bearer <API key>`.",
			content: { "text/plain": { schema: z.string() } },
		},

		[StatusCodes.UNSUPPORTED_MEDIA_TYPE]: {
			description: "The `Content-Type` header is not `application/json`.",
			content: { "text/plain": { schema: z.string() } },
		},

		[StatusCodes.UNAUTHORIZED]: {
			description: "The API key is missing or wrong.",
			content: { "text/plain": { schema: z.string() } },
		},
	},
});

bossResults.openapi(postBossResults, async (c) => {
	const result = c.req.valid("json");
	const rest = createRest(c.env.DISCORD_BOT_TOKEN);

	let channels: string[];
	try {
		channels = await getBossResultsChannels(c.env.DATABASE);
	} catch (error) {
		console.error(error);
		return c.json({ message: "Error querying database" }, StatusCodes.INTERNAL_SERVER_ERROR);
	}

	const responses = await Promise.allSettled(
		channels.map((channelId) =>
			rest("POST", "/channels/{channel.id}/messages", [channelId], {
				embeds: [buildBossResultsEmbed(result)],
			})
		)
	);

	let failed = 0;
	for (const [i, response] of responses.entries()) {
		if (response.status === "fulfilled" && response.value.ok) continue;

		failed++;
		if (response.status === "rejected") console.error(channels[i], response.reason);
		else console.error(channels[i], response.value.status, await response.value.text());
	}

	return c.json({ message: "Boss results processed", sent: channels.length - failed, failed }, StatusCodes.OK);
});

export default bossResults;
