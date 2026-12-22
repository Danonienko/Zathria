import { OpenAPIHono, z } from "@hono/zod-openapi";
import { StatusCodes } from "http-status-codes";

export const ValidationErrorSchema = z
	.object({
		message: z.string(),
		issues: z.array(z.object({ path: z.string(), message: z.string() })),
	})
	.openapi("ValidationError");

export default function createRouter() {
	return new OpenAPIHono<{ Bindings: Env }>({
		defaultHook: (result, c) => {
			if (!result.success)
				return c.json(
					{
						message: "Validation failed",
						issues: result.error.issues.map((i) => ({
							path: i.path.join("."),
							message: i.message,
						})),
					},
					StatusCodes.UNPROCESSABLE_ENTITY
				);
		},
	});
}
