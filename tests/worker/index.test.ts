import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

describe("worker routing", () => {
	it("greets on GET /", async () => {
		const res = await exports.default.fetch("https://zathria.test/");

		expect(res.status).toBe(200);
		expect(await res.text()).toBe("Hello, world!");
	});

	it("returns 404 for an unknown path", async () => {
		const res = await exports.default.fetch("https://zathria.test/does-not-exist");

		expect(res.status).toBe(404);
	});
});
