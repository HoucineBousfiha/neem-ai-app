import type { MetadataRoute } from "next";

import { categories, postsFor, postsIn } from "@/lib/blog";
import { listCategories, listSlugs } from "@/lib/data/marketplace";
import { LOCALES, localeHref } from "@/lib/i18n";
import { IMAGEKIT_ENDPOINT } from "@/lib/imagekit";
import { site } from "@/lib/site";

// Products and shops come and go: made on request (the reads are kept a minute).
export const dynamic = "force-dynamic";

/** Every page in every language it exists in, each listing its other languages (hreflang). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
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

  // Without the database (a preview, an outage) the rest of the site is still listed.
  const [slugs, productCategories] = await Promise.all([listSlugs(), listCategories("en")]).catch((err: unknown) => {
    console.error("The sitemap couldn't read the marketplace:", err);
    return [{ products: [], shops: [] }, []] as [Awaited<ReturnType<typeof listSlugs>>, Awaited<ReturnType<typeof listCategories>>];
  });
  const market = [
    ...entry("/market", LOCALES, { changeFrequency: "daily", priority: 0.9 }),
    ...entry("/explore", LOCALES, { changeFrequency: "daily", priority: 0.8 }),
    ...entry("/explore?show=shops", LOCALES, { changeFrequency: "daily", priority: 0.7 }),
    ...productCategories.flatMap((c) => entry(`/explore?category=${c.id}`, LOCALES, { changeFrequency: "daily", priority: 0.7 })),
    ...slugs.products.flatMap((p) => entry(`/products/${p.slug}`, LOCALES, { lastModified: new Date(p.updated_at), changeFrequency: "daily", priority: 0.8 })),
    ...slugs.shops.flatMap((s) => entry(`/shops/${s.slug}`, LOCALES, { lastModified: new Date(s.updated_at), changeFrequency: "weekly", priority: 0.6 })),
  ];

  return [...pages, ...market, ...topics, ...articles];
}
