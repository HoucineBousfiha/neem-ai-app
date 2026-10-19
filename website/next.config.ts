import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is static: build plain HTML/CSS/JS into out/, served by Cloudflare (wrangler.jsonc).
  output: "export",
  trailingSlash: false,
  images: {
    loader: "custom",
    loaderFile: "./lib/imagekit-loader.ts",
  },
  turbopack: {
    // A separate project inside the app repo: don't let Next pick the app's lockfile as the root.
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
