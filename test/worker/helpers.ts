import { env } from "cloudflare:workers";
import { afterEach, beforeEach, vi } from "vite-plus/test";

// Handlers must not reach the Discord API: the bot token bound in tests is the real development one.
export const fetchMock = vi.fn<typeof fetch>();

// Assert on this mock, not on `console.error`: the Workers runtime returns a bound wrapper there, not the spy.
export const consoleError = vi.fn<typeof console.error>();

/**
 * Blocks network requests and captures `console.error`. Call it once at the top of a test file.
 *
 * `setupDiscordTests()` already calls it, so Discord tests do not need to.
 */
export function setupMocks() {
	beforeEach(() => {
		fetchMock.mockReset();
		fetchMock.mockRejectedValue(new Error("Tests must not make network requests"));
		vi.stubGlobal("fetch", fetchMock);

		consoleError.mockReset();
		vi.spyOn(console, "error").mockImplementation(consoleError);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});
}

/** Makes every database query throw until the end of the test, and returns the error. */
export function breakDatabase() {
	const error = new Error("D1_ERROR: test");
	vi.spyOn(env.DATABASE, "prepare").mockImplementation(() => {
		throw error;
	});
	return error;
}
