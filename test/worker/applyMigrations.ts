import { applyD1Migrations, type D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Typed here and not on the global `Env`, so that code in `src/` cannot use this test-only binding.
const { DATABASE, TEST_MIGRATIONS } = env as Env & { TEST_MIGRATIONS: D1Migration[] };

await applyD1Migrations(DATABASE, TEST_MIGRATIONS);
