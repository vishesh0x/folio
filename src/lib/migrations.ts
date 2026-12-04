/**
 * Which database migrations this build expects but the database has not had applied.
 *
 * Cloudflare's Git builds deploy the code only; migrations are applied separately
 * (`npm run db:remote`). When one is missing, the features that need it fail with "no such table"
 * errors, so the dashboard shows a warning listing what to apply.
 */
import { env } from 'cloudflare:workers';

let upToDate = false;  // Once everything is applied it stays applied, so later checks are skipped

/** Names of migration files not yet applied, or [] when all are (or the state cannot be read). */
export async function pendingMigrations(): Promise<string[]> {
  if (upToDate) return [];
  try {
    const { results } = await env.DB.prepare('SELECT name FROM d1_migrations').all<{ name: string }>();
    const applied = new Set(results.map((r) => r.name));
    const pending = __MIGRATIONS__.filter((m) => !applied.has(m));
    if (pending.length === 0) upToDate = true;
    return pending;
  } catch {
    return [];  // No migrations table (set up another way) or the database is busy: say nothing
  }
}
