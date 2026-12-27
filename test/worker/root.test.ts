import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

it("reports that the Worker is running", async () => {
	const response = await exports.default.fetch(new Request("https://example.com/"));

	expect(response.status).toBe(200);
	await expect(response.text()).resolves.toContain("Worker Operational");
});
