import { swaggerUI } from "@hono/swagger-ui";
import { StatusCodes } from "http-status-codes";

import Discord from "#discord/index.ts";
import createRouter from "#lib/createRouter.ts";
import { authenticateRoblox } from "#roblox/Authentication.ts";

import bossResults from "./roblox/routes/boss-results/index.ts";

const app = createRouter();

//#region OpenAPI
app.openAPIRegistry.registerComponent("securitySchemes", "RobloxApiKey", {
	type: "http",
	scheme: "bearer",
});

app.use("/roblox/*", authenticateRoblox);

app.route("/roblox", bossResults);

app.doc31("/openapi.json", {
	openapi: "3.1.0",
	info: { title: "Zathria API", version: "1.0.0" },
});

app.get("/docs", swaggerUI({ url: "/openapi.json" }));
//#endregion

//#region Discord
app.get("/discord/health", async (c) => {
	try {
		return await Discord.fetch(c.req.raw, c.env, c.executionCtx);
	} catch (error) {
		console.error(error);

		return c.json(
			{
				message: error instanceof Error ? error.message : "discord-hono error",
			},
			StatusCodes.INTERNAL_SERVER_ERROR
		);
	}
});

app.post("/discord/interactions", async (c) => {
	try {
		return await Discord.fetch(c.req.raw, c.env, c.executionCtx);
	} catch (error) {
		console.error(error);

		return c.json(
			{ message: error instanceof Error ? error.message : "Interaction error" },
			StatusCodes.INTERNAL_SERVER_ERROR
		);
	}
});
//#endregion

app.get("/", (c) => c.text("Worker Operational ✅"));

export default app satisfies ExportedHandler<Env>;
