export async function getBossResultsChannelId(db: D1Database, guild_id: string) {
	return db
		.prepare(`
        SELECT boss_results_channel
        FROM guild_config
        WHERE guild_id = ?`)
		.bind(guild_id)
		.first<string>("boss_results_channel");
}

export async function setBossResultsChannel(db: D1Database, guild_id: string, channelId: string) {
	return db
		.prepare(`
        INSERT INTO guild_config (guild_id, boss_results_channel)
        VALUES (?, ?)
        ON CONFLICT (guild_id) DO UPDATE
        SET boss_results_channel = excluded.boss_results_channel`)
		.bind(guild_id, channelId)
		.run();
}
