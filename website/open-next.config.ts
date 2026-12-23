import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Prerendered pages (marketing, blog, legal) are read from the Worker's static assets: no R2 bucket,
// queue or tag cache. Dynamic pages render on each request. Revalidation needs R2 (see
// https://opennext.js.org/cloudflare/caching) once a page uses it.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
});
