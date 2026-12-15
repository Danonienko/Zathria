import { describe, expect, it } from "vite-plus/test";

import { DISCORD_APPS, discordAppFor } from "../../discord.config.ts";

describe("discordAppFor", () => {
	it("uses the production app in production mode (cf build and cf deploy)", () => {
		expect(discordAppFor("production")).toBe(DISCORD_APPS.production);
	});

	it.each([["development"], ["test"], [undefined]])("uses the development app in mode %s", (mode) => {
		expect(discordAppFor(mode)).toBe(DISCORD_APPS.development);
	});

	it("rejects any other mode", () => {
		expect(() => discordAppFor("staging")).toThrow(
			`No Discord App for mode "staging". Use "development" or "production".`
		);
	});

	it("keeps the two apps apart", () => {
		expect(DISCORD_APPS.production.id).not.toBe(DISCORD_APPS.development.id);
		expect(DISCORD_APPS.production.publicKey).not.toBe(DISCORD_APPS.development.publicKey);
	});
});
