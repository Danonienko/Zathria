import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

it("documents the Roblox routes, but not the Discord ones", async () => {
	const response = await exports.default.fetch(new Request("https://example.com/openapi.json"));

	expect(response.status).toBe(200);
	const { paths } = await response.json<{ paths: object }>();
	expect(Object.keys(paths)).toEqual(["/roblox/boss-results"]);
});

it("documents the API key that the Roblox routes require", async () => {
	const response = await exports.default.fetch(new Request("https://example.com/openapi.json"));

	await expect(response.json()).resolves.toMatchObject({
		components: { securitySchemes: { RobloxApiKey: { type: "http", scheme: "bearer" } } },
		paths: { "/roblox/boss-results": { post: { security: [{ RobloxApiKey: [] }] } } },
	});
});

it("serves Swagger UI for the OpenAPI document", async () => {
	const response = await exports.default.fetch(new Request("https://example.com/docs"));

	expect(response.status).toBe(200);
	await expect(response.text()).resolves.toContain("/openapi.json");
});
