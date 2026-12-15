import type { Context } from "hono";
import { StatusCodes } from "http-status-codes";

export default function postBossResults(c: Context) {
	return c.json({ message: "Not implemented" }, StatusCodes.NOT_IMPLEMENTED);
}
