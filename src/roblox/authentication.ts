import { bearerAuth } from "hono/bearer-auth";
import { timingSafeEqual } from "hono/utils/buffer";

export const authenticateRoblox = bearerAuth<{ Bindings: Env }>({
	verifyToken: (token, c) => timingSafeEqual(token, c.env.ROBLOX_API_KEY),
});
