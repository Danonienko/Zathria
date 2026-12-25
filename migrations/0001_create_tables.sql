-- database: ../.cloudflare/state/v3/d1/miniflare-D1DatabaseObject/1e405f29467be636cca9833278889354070219546d8f256918e57835140efc2c.sqlite
-- Migration number: 0001 	 2026-12-24T14:04:28.913Z
CREATE TABLE
    guild_config (
        guild_id TEXT PRIMARY KEY,
        boss_results_channel TEXT
    ) STRICT;
