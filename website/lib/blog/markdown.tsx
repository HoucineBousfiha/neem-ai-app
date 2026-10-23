import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { HowNeemWorksDemo } from "@/components/demo/how-neem-works-demo";
import { SplitCompare } from "@/components/landing/face-compare";
import { getDict, localeHref, type Locale } from "@/lib/i18n";

// A small Markdown dialect for the articles (see Post.body in ./types). Server-rendered to plain
// HTML, so the articles cost no JavaScript.

type Block =
  | { kind: "h2" | "h3"; text: string; id: string }
  | { kind: "p"; text: string }
  | { kind: "ul" | "ol"; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "callout"; tone: "tip" | "note" | "warning"; title: string; text: string }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "images"; images: { alt: string; src: string; caption?: string }[] }
  | { kind: "compare" }
  | { kind: "demo" };

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/;

/** A heading's anchor: lowercase words joined by "-", accents dropped (Arabic letters are kept). */
export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/\*|\[|\]\([^)]*\)/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

export function parse(body: string): Block[] {
  const chunks = body
    .trim()
    .split(/\n\s*\n/)
    .map((c) =>
      c
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    );

  return chunks.map((lines): Block => {
    const first = lines[0];
    if (first.startsWith("### ")) return { kind: "h3", text: first.slice(4), id: slugify(first.slice(4)) };
    if (first.startsWith("## ")) return { kind: "h2", text: first.slice(3), id: slugify(first.slice(3)) };
    if (first === "::compare") return { kind: "compare" };
    if (first === "::demo") return { kind: "demo" };
    if (lines.every((l) => IMAGE_LINE.test(l))) {
      return {
        kind: "images",
        images: lines.map((l) => {
          const [, alt, src, caption] = l.match(IMAGE_LINE)!;
          return { alt, src, caption };
        }),
      };
    }
    if (lines.every((l) => l.startsWith("- "))) return { kind: "ul", items: lines.map((l) => l.slice(2)) };
    if (lines.every((l) => /^\d+\.\s/.test(l))) return { kind: "ol", items: lines.map((l) => l.replace(/^\d+\.\s/, "")) };
    if (first.startsWith(">")) {
      const text = lines.map((l) => l.replace(/^>\s?/, "")).join(" ");
      const callout = text.match(/^\[!(tip|note|warning)\]\s*([^:]*):\s*(.*)$/);
      if (callout) return { kind: "callout", tone: callout[1] as "tip" | "note" | "warning", title: callout[2], text: callout[3] };
      return { kind: "quote", text };
    }
    if (first.startsWith("|")) {
      const cells = (l: string) =>
        l
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => c.trim());
      const [head, , ...rows] = lines;
      return { kind: "table", head: cells(head), rows: rows.map(cells) };
    }
    return { kind: "p", text: lines.join(" ") };
  });
}

/** The article's sections, for the table of contents. */
export function headings(body: string) {
  return parse(body)
    .filter((b): b is Extract<Block, { kind: "h2" | "h3" }> => b.kind === "h2")
    .map((b) => ({ id: b.id, title: stripInline(b.text) }));
}

/** Plain text, for reading time and search. */
export function stripInline(text: string) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*?([^*]+)\*\*?/g, "$1");
}

const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;

/** Typographic quotes, so the articles can be written with plain ' and ". */
function typo(text: string) {
  return text
    .replace(/(^|[\s(])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s(])'/g, "$1‘")
    .replace(/'/g, "’");
}

/** Inline text; site links (starting with "/") open in the article's language. */
function Inline({ text, locale }: { text: string; locale: Locale }) {
  const parts = text.split(INLINE).filter(Boolean);
  return (
    <>
      {parts.map((part, i): ReactNode => {
        if (part.startsWith("**")) return <strong key={i}>{typo(part.slice(2, -2))}</strong>;
        if (part.startsWith("*")) return <em key={i}>{typo(part.slice(1, -1))}</em>;
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const [, label, href] = link;
          return href.startsWith("/") ? (
            <Link key={i} href={localeHref(locale, href)}>
              {typo(label)}
            </Link>
          ) : (
            <a key={i} href={href} target="_blank" rel="noopener noreferrer">
              {typo(label)}
            </a>
          );
        }
        return typo(part);
      })}
    </>
  );
}

const PORTRAIT = /face-models|onboarding\/face/;

// Arabic letters have no italics: emphasis is shown with weight instead (globals.css).
export function Markdown({ body, locale }: { body: string; locale: Locale }) {
  const t = getDict(locale).blog;
  return (
    <div className="blog-prose">
      {parse(body).map((block, i) => {
        switch (block.kind) {
          case "h2":
            return (
              <h2 key={i} id={block.id}>
                <Inline text={block.text} locale={locale} />
              </h2>
            );
          case "h3":
            return (
              <h3 key={i} id={block.id}>
                <Inline text={block.text} locale={locale} />
              </h3>
            );
          case "p":
            return (
              <p key={i}>
                <Inline text={block.text} locale={locale} />
              </p>
            );
          case "ul":
          case "ol": {
            const List = block.kind;
            return (
              <List key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Inline text={item} locale={locale} />
                  </li>
                ))}
              </List>
            );
          }
          case "quote":
            return (
              <blockquote key={i}>
                <Inline text={block.text} locale={locale} />
              </blockquote>
            );
          case "callout":
            return (
              <aside key={i} className={`callout callout-${block.tone}`}>
                <p className="callout-title">
                  <Inline text={block.title || t.callout[block.tone]} locale={locale} />
                </p>
                <p>
                  <Inline text={block.text} locale={locale} />
                </p>
              </aside>
            );
          case "table":
            return (
              <div key={i} className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      {block.head.map((h, j) => (
                        <th key={j} scope="col">
                          <Inline text={h} locale={locale} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, j) => (
                      <tr key={j}>
                        {row.map((cell, k) => (
                          <td key={k}>
                            <Inline text={cell} locale={locale} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "images": {
            const gallery = block.images.length > 1;
            const caption = block.images.map((img) => img.caption).filter(Boolean).join(" ");
            return (
              <figure key={i} className={gallery ? "gallery" : undefined}>
                <div className={gallery ? `grid gap-3 ${block.images.length === 3 ? "grid-cols-3" : "grid-cols-2"}` : undefined}>
                  {block.images.map((img) => (
                    <div
                      key={img.src}
                      className={`relative overflow-hidden rounded-[22px] bg-surface-muted ring-1 ring-line ${
                        PORTRAIT.test(img.src) ? "aspect-[4/5]" : "aspect-[16/9]"
                      }`}>
                      <Image
                        src={img.src}
                        alt={img.alt}
                        fill
                        sizes={gallery ? "(min-width: 768px) 240px, 45vw" : "(min-width: 768px) 720px, 100vw"}
                        className="object-cover"
                      />
                    </div>
                  ))}
                </div>
                {caption && <figcaption>{caption}</figcaption>}
              </figure>
            );
          }
          case "compare":
            return (
              <figure key={i}>
                <SplitCompare className="relative mx-auto aspect-[1024/1229] w-full max-w-[380px] rounded-[26px] bg-surface-muted ring-1 ring-line" />
                <figcaption>{t.compareCaption}</figcaption>
              </figure>
            );
          case "demo":
            return (
              <figure key={i}>
                <HowNeemWorksDemo className="mx-auto aspect-[402/820] w-full max-w-[402px]" />
                <figcaption>{t.demoCaption}</figcaption>
              </figure>
            );
        }
      })}
    </div>
  );
}
