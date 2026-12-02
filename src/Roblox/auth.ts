import { bearerAuth } from "hono/bearer-auth";
import { createMiddleware } from "hono/factory";
import { StatusCodes } from "http-status-codes";

/**
 * Requires `Authorization: Bearer <ROBLOX_BOSS_RESULTS_TOKEN>`.
 *
 * Fails closed: if the secret is not configured, every request is refused with 500 instead of
 * being let through. The token comparison is timing-safe (handled by Hono's bearerAuth).
 */
export const requireRobloxBearerToken = createMiddleware<{ Bindings: Env }>(async (c, next) => {
	const token = c.env.ROBLOX_BOSS_RESULTS_TOKEN;
	if (!token) {
		return c.json({ error: "Roblox bearer token is not configured" }, StatusCodes.INTERNAL_SERVER_ERROR);
	}

	return bearerAuth<{ Bindings: Env }>({
		token,
		noAuthenticationHeader: { message: { error: "Unauthorized" } },
		invalidAuthenticationHeader: { message: { error: "Bad Request" } },
		invalidToken: { message: { error: "Unauthorized" } },
	})(c, next);
});
