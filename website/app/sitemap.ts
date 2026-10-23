import type { MetadataRoute } from "next";

import { categories, postsFor, postsIn } from "@/lib/blog";
import { LOCALES, localeHref } from "@/lib/i18n";
import { IMAGEKIT_ENDPOINT } from "@/lib/imagekit";
import { site } from "@/lib/site";

export const dynamic = "force-static";

/** Every page in every language it exists in, each listing its other languages (hreflang). */
export default function sitemap(): MetadataRoute.Sitemap {
  const entry = (path: string, locales: readonly (typeof LOCALES)[number][], extra: Omit<MetadataRoute.Sitemap[number], "url">) =>
    locales.map((locale) => ({
      url: `${site.url}${localeHref(locale, path)}`,
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, `${site.url}${localeHref(l, path)}`])) },
      ...extra,
    }));

  const pages = ["/", "/blog", "/about", "/support", "/contact", "/privacy", "/terms"].flatMap((path) =>
    entry(path, LOCALES, {
      changeFrequency: path === "/blog" ? "weekly" : "monthly",
      priority: path === "/" ? 1 : path === "/blog" ? 0.9 : 0.5,
    }),
  );

  const topics = categories.flatMap((c) =>
    entry(
      `/blog/topic/${c.id}`,
      LOCALES.filter((l) => postsIn(l, c.id).length > 0),
      { changeFrequency: "weekly", priority: 0.7 },
    ),
  );

  const articles = postsFor("en").flatMap((p) =>
    entry(
      `/blog/${p.slug}`,
      LOCALES.filter((l) => postsFor(l).some((q) => q.slug === p.slug)),
      {
        lastModified: p.updated ?? p.published,
        changeFrequency: "monthly",
        priority: 0.8,
        images: [`${IMAGEKIT_ENDPOINT}/${p.cover.src}`],
      },
    ),
  );

  return [...pages, ...topics, ...articles];
}
