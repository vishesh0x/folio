/**
 * Applies pending D1 migrations when Cloudflare builds the production branch from Git.
 *
 * Cloudflare's Git builds (Workers Builds) run the build command and then `npx wrangler deploy`,
 * which uploads code but never touches the database. Without this step a new migration stays
 * unapplied and the features that need it fail. It runs at the end of `npm run build`, so a build
 * that fails never changes the database.
 *
 * Runs only when WORKERS_CI=1 (set by Workers Builds) and the branch is the production branch
 * (main, or PRODUCTION_BRANCH if you set that build variable). Preview builds of other branches are
 * skipped: they share the production database (see `previews` in wrangler.jsonc), so an unmerged
 * migration must not reach it. Locally it does nothing; use `npm run db:remote` or `npm run deploy`.
 *
 * Set the build variable SKIP_MIGRATIONS=1 to turn it off (for example, if the build's API token
 * lacks D1 permission and you apply migrations by hand).
 */
import { execFileSync } from 'node:child_process';

const DB = 'folio-db';
const ci = process.env.WORKERS_CI === '1';
const branch = process.env.WORKERS_CI_BRANCH ?? '';
const production = process.env.PRODUCTION_BRANCH || 'main';

if (!ci) process.exit(0);
if (process.env.SKIP_MIGRATIONS === '1') { console.log('[migrations] SKIP_MIGRATIONS=1: not applying database migrations.'); process.exit(0); }
if (branch !== production) { console.log(`[migrations] Branch "${branch}" is not "${production}": not applying database migrations.`); process.exit(0); }

console.log(`[migrations] Applying pending migrations to ${DB} before deploy...`);
try {
  // CI=true (set by Workers Builds) makes Wrangler skip its confirmation prompt.
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', DB, '--remote'], { stdio: 'inherit', env: { ...process.env, CI: 'true' } });
} catch {
  console.error(`
[migrations] Could not apply database migrations, so this build stops here and the live site is unchanged.
Deploying anyway would run code that needs tables the database does not have yet.
 - If the error above mentions authentication or permissions, the build's API token cannot edit D1:
   give it D1 Edit permission (Workers & Pages > your Worker > Settings > Build > API token), or set
   the build variable SKIP_MIGRATIONS=1 and run \`npm run db:remote\` yourself.
 - Otherwise, fix the migration and push again.`);
  process.exit(1);
}
