import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server rendering on Cloudflare Workers through OpenNext (open-next.config.ts, wrangler.jsonc).
  // Marketing, blog and legal pages are still prerendered at build time and served as they are.
  trailingSlash: false,
  // A separate project inside the app repo: don't let Next pick the app's lockfile as the root. The
  // app code the website shares is copied into neem/ (npm run web:sync in the app).
  outputFileTracingRoot: import.meta.dirname,
  images: {
    loader: "custom",
    loaderFile: "./lib/imagekit-loader.ts",
  },
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

// Cloudflare bindings and .dev.vars in `next dev`.
initOpenNextCloudflareForDev();
