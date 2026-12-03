import type { Context } from "hono";
import { StatusCodes } from "http-status-codes";

/** Handles GET /, a liveness check. */
export function getHealth(c: Context) {
	return c.text("Hello World!", StatusCodes.OK);
}
