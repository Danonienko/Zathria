import { createRoute, z } from "@hono/zod-openapi";
import { StatusCodes } from "http-status-codes";

import createRouter, { ValidationErrorSchema } from "#lib/createRouter.ts";
import BossResultSchema from "#roblox/schemas/BossResultSchema.ts";

const bossResults = createRouter();

const postBossResults = createRoute({
	method: "post",
	path: "/boss-results",
	request: {
		body: {
			content: { "application/json": { schema: BossResultSchema } },
			required: true,
		},
	},
	responses: {
		[StatusCodes.OK]: {
			content: {
				"application/json": {
					schema: z.object({
						message: z.string(),
					}),
				},
			},
		},

		[StatusCodes.UNPROCESSABLE_ENTITY]: {
			content: {
				"application/json": {
					schema: ValidationErrorSchema,
				},
			},
		},
	},
});

bossResults.openapi(postBossResults, (c) => c.json({ message: "Not implemented" }, StatusCodes.OK));

export default bossResults;
