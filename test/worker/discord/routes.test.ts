import { createExecutionContext } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vite-plus/test";

import Discord from "#discord/index.ts";

import app from "../../../src/index.ts";
import { consoleError, HEALTH_URL, INTERACTIONS_URL, setupDiscordTests } from "./helpers.ts";

setupDiscordTests();

it("reports that the Discord app is healthy", async () => {
	const response = await exports.default.fetch(new Request(HEALTH_URL));

	expect(response.status).toBe(200);
	await expect(response.text()).resolves.toContain("Operational");
});

describe("when the Discord app throws", () => {
	it.each([
		{ method: "GET", url: HEALTH_URL, thrown: new Error("boom"), message: "boom" },
		{ method: "GET", url: HEALTH_URL, thrown: "boom", message: "discord-hono error" },
		{ method: "POST", url: INTERACTIONS_URL, thrown: new Error("boom"), message: "boom" },
		{ method: "POST", url: INTERACTIONS_URL, thrown: "boom", message: "Interaction error" },
	])("$method $url returns 500 with '$message'", async ({ method, url, thrown, message }) => {
		vi.spyOn(Discord, "fetch").mockRejectedValue(thrown);

		const response = await app.fetch(new Request(url, { method }), env, createExecutionContext());

		expect(response.status).toBe(500);
		await expect(response.json()).resolves.toEqual({ message });
		expect(consoleError).toHaveBeenCalledExactlyOnceWith(thrown);
	});
});
