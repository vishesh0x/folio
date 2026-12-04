/**
 * Cloudflare Workers types for `astro check`.
 *
 * The full Workers runtime typings (`wrangler types` or the global `@cloudflare/workers-types`)
 * redeclare DOM globals such as Element, Response and CacheStorage, which breaks the browser
 * scripts in .astro files. Instead, the few Workers types the server code uses are imported from
 * the module form of @cloudflare/workers-types and exposed as globals here, next to the DOM.
 */
import type * as CF from '@cloudflare/workers-types/index.ts';

declare global {
  type D1Database = CF.D1Database;
  type D1PreparedStatement = CF.D1PreparedStatement;
  type R2Bucket = CF.R2Bucket;
  type ImagesBinding = CF.ImagesBinding;

  /** Workers' default edge cache (caches.default). */
  interface CacheStorage {
    readonly default: Cache;
  }

  /** Streaming HTML rewriter available in the Workers runtime. */
  const HTMLRewriter: typeof CF.HTMLRewriter;
}
