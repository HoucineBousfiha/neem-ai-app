import type { MetadataRoute } from "next";

import { categories, posts } from "@/lib/blog";
import { IMAGEKIT_ENDPOINT } from "@/lib/imagekit";
import { site } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/blog", "/about", "/support", "/contact", "/privacy", "/terms"].map((path) => ({
    url: `${site.url}${path}`,
    changeFrequency: path === "/blog" ? ("weekly" as const) : ("monthly" as const),
    priority: path === "" ? 1 : path === "/blog" ? 0.9 : 0.5,
  }));

  return [
    ...pages,
    ...categories.map((c) => ({
      url: `${site.url}/blog/topic/${c.id}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...posts.map((p) => ({
      url: `${site.url}/blog/${p.slug}`,
      lastModified: p.updated ?? p.published,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      images: [`${IMAGEKIT_ENDPOINT}/${p.cover.src}`],
    })),
  ];
}
