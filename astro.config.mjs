/**
 * Astro configuration for the Cloudflare Workers build.
 */

import { readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  session: false,  // Sessions are kept in D1, so skip the adapter's KV session store
  output: 'server',
  adapter: cloudflare(),
  security: { checkOrigin: false },  // The site performs its own same-origin check in src/middleware.ts so the refusal can be a designed page
  // Never inline scripts into the HTML: the site's Content-Security-Policy only allows external files
  // and nonce-tagged scripts. BUILD_ID changes on every build. It is part of the page-cache key and the
  // ETag (src/middleware.ts), so after a deploy no visitor, browser or edge cache is handed old HTML
  // that points at CSS/JS files the new build no longer has.
  // MIGRATIONS lists the database migration files this build expects, so the dashboard can warn when
  // one has not been applied (src/lib/migrations.ts).
  vite: {
    define: {
      __BUILD_ID__: JSON.stringify(Date.now().toString(36)),
      __MIGRATIONS__: JSON.stringify(readdirSync(new URL('./migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort()),
    },
    build: { assetsInlineLimit: 0 },
  },
  // Put the stylesheet inside each page. A separate CSS file blocks first paint until it has been
  // downloaded (an extra round trip); inline <style> is allowed by the site's CSP (style-src
  // 'unsafe-inline'). Fonts and images are still separate files (assetsInlineLimit: 0).
  build: { inlineStylesheets: 'always' },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
});
