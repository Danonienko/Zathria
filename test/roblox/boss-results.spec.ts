import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../../src/index";

// Covers bearer-token authorization for POST /roblox/boss-results. The endpoint body is still a
// 501 stub, so the success path is asserted as "reached the handler".

const TOKEN = "test-roblox-boss-token";

// The test env has no secrets, so inject a known token for these tests.
const configuredEnv = { ...env, ROBLOX_BOSS_RESULTS_TOKEN: TOKEN } as Env;

async function postBossResults(headers: Record<string, string> = {}, testEnv: Env = configuredEnv) {
	const ctx = createExecutionContext();
	const request = new Request("https://example.com/roblox/boss-results", { method: "POST", headers });
	const response = await worker.fetch(request, testEnv, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

describe("POST /roblox/boss-results: bearer token authorization", () => {
	it("reaches the handler when the correct bearer token is sent", async () => {
		const response = await postBossResults({ Authorization: `Bearer ${TOKEN}` });

		expect(response.status).toBe(501);
		expect(await response.json()).toEqual({ error: "Endpoint not implemented" });
	});

	it("rejects a request with no Authorization header with 401", async () => {
		const response = await postBossResults();

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "Unauthorized" });
	});

	it("rejects a wrong bearer token with 401", async () => {
		const response = await postBossResults({ Authorization: "Bearer not-the-token" });

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "Unauthorized" });
	});

	it("rejects a token that is only a prefix of the configured token with 401", async () => {
		const response = await postBossResults({ Authorization: `Bearer ${TOKEN.slice(0, -1)}` });

		expect(response.status).toBe(401);
	});

	it("rejects a non-Bearer scheme with 400", async () => {
		const response = await postBossResults({ Authorization: `Basic ${TOKEN}` });

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "Bad Request" });
	});

	it("returns 500 and never reaches the handler when the secret is not configured", async () => {
		const unconfigured = { ...env, ROBLOX_BOSS_RESULTS_TOKEN: undefined } as unknown as Env;

		const response = await postBossResults({ Authorization: `Bearer ${TOKEN}` }, unconfigured);

		expect(response.status).toBe(500);
	});

	it("returns 500 when the configured secret is an empty string", async () => {
		const emptyToken = { ...env, ROBLOX_BOSS_RESULTS_TOKEN: "" } as Env;

		const response = await postBossResults({ Authorization: "Bearer " }, emptyToken);

		expect(response.status).toBe(500);
	});
});
