export async function getBossResultsChannels(db: D1Database) {
	const { results } = await db
		.prepare(`
        SELECT boss_results_channel
        FROM guild_config
        WHERE boss_results_channel is NOT NULL`)
		.all<{ boss_results_channel: string }>();

	return results.map((row) => row.boss_results_channel);
}
