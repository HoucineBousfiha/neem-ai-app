import { postsFor } from "@/lib/blog";
import { getDict } from "@/lib/i18n";
import { site } from "@/lib/site";

// The English articles (the French and Arabic ones are in the sitemap).
const t = getDict("en").blog;

// Built once into out/blog/rss.xml by the static export.
export const dynamic = "force-static";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function GET() {
  const items = postsFor("en")
    .map(
      (p) => `    <item>
      <title>${escape(p.title)}</title>
      <link>${site.url}/blog/${p.slug}</link>
      <guid isPermaLink="true">${site.url}/blog/${p.slug}</guid>
      <description>${escape(p.description)}</description>
      <category>${escape(t.categories[p.category].label)}</category>
      <pubDate>${new Date(`${p.published}T08:00:00Z`).toUTCString()}</pubDate>
    </item>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escape(t.title)}</title>
    <link>${site.url}/blog</link>
    <description>${escape(t.description)}</description>
    <language>en</language>
    <atom:link href="${site.url}/blog/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>`;

  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
