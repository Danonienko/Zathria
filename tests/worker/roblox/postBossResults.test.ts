import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

const BOSS_RESULTS_URL = "https://zathria.test/roblox/boss-results";

describe("POST /roblox/boss-results", () => {
	it("is not implemented yet", async () => {
		const res = await exports.default.fetch(BOSS_RESULTS_URL, { method: "POST" });

		expect(res.status).toBe(501);
		expect(await res.json()).toEqual({ message: "Not implemented" });
	});
});

describe("GET /roblox/boss-results", () => {
	it("is not routed", async () => {
		const res = await exports.default.fetch(BOSS_RESULTS_URL);

		expect(res.status).toBe(404);
	});
});
