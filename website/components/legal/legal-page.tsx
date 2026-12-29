import Link from "next/link";

import { Footer } from "@/components/footer";
import { Backdrop } from "@/components/landing/parts";
import { Navbar } from "@/components/navbar";
import { Rich } from "@/components/rich";
import { fmt, formatDate, getDict, localeHref, type Locale } from "@/lib/i18n";
import { images } from "@/lib/imagekit";
import { legal } from "@/lib/site";

import { TableOfContents } from "./toc";

export type LegalSection = { id: string; title: string; content: React.ReactNode };

/** One legal or help document in one language (content/legal/<page>/<locale>.tsx). */
export type LegalDoc = {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  title: string;
  intro: React.ReactNode;
  highlights?: { title: string; body: string }[];
  /** ISO date, when this document changed later than the others. */
  lastUpdated?: string;
  sections: LegalSection[];
};

/**
 * A legal document: a quiet header over the leaves, a sticky glass table of contents, and the text
 * on a solid surface (glass never sits behind long body text).
 */
export function LegalPage({
  locale,
  path,
  doc: { eyebrow, title, intro, highlights, lastUpdated = legal.lastUpdated, sections },
  effectiveDate = true,
}: {
  locale: Locale;
  /** The page's language-free path, for the link to its English version. */
  path: string;
  doc: LegalDoc;
  /** Agreements show when they take effect; help pages only their last update. */
  effectiveDate?: boolean;
}) {
  const t = getDict(locale);
  const updated = fmt(t.legal.lastUpdated, { date: formatDate(locale, lastUpdated) });
  return (
    <>
      <Navbar />
      <main>
        <header className="relative overflow-hidden">
          <Backdrop src={images.heroBackdrop} preload imageClassName="object-cover object-[80%_40%] opacity-70" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/30" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas" />
          <div className="relative mx-auto max-w-[1180px] px-6 pt-36 pb-14 sm:pt-44 sm:pb-20">
            <p className="text-[12px] font-semibold tracking-[0.16em] text-tagline uppercase">{eyebrow}</p>
            <h1 className="mt-4 font-display text-[44px] leading-[1.05] font-semibold tracking-[-0.02em] text-heading sm:text-[60px]">
              {title}
            </h1>
            <div className="mt-5 max-w-[620px] text-[16px] leading-relaxed text-foreground-muted">{intro}</div>
            <div className="mt-7 flex flex-wrap gap-2.5 text-[12.5px]">
              <span className="glass-lite rounded-full px-3.5 py-1.5 font-medium text-heading">{updated}</span>
              {effectiveDate && (
                <span className="glass-lite rounded-full px-3.5 py-1.5 font-medium text-foreground-muted">
                  {fmt(t.legal.effective, { date: formatDate(locale, legal.effectiveDate) })}
                </span>
              )}
            </div>
            {/* A translation: the English text prevails, one tap away. */}
            {t.legal.translation && (
              <p className="mt-5 max-w-[620px] text-[13px] leading-relaxed text-foreground-subtle">
                <Rich
                  text={t.legal.translation}
                  tags={{
                    link: (text) => (
                      <Link href={path} hrefLang="en" className="font-medium text-mark underline underline-offset-2">
                        {text}
                      </Link>
                    ),
                  }}
                />
              </p>
            )}
          </div>
        </header>

        {highlights && (
          <section aria-label={t.legal.atAGlance} className="mx-auto max-w-[1180px] px-6">
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {highlights.map((h) => (
                <li key={h.title} className="glass glass-sheen rounded-[24px] p-5">
                  <h2 className="text-[14px] font-semibold text-heading">{h.title}</h2>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-foreground-muted">{h.body}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mx-auto grid max-w-[1180px] gap-10 px-6 py-14 lg:grid-cols-[260px_1fr] lg:gap-14 lg:py-20">
          <aside className="lg:sticky lg:top-28 lg:self-start">
            <TableOfContents items={sections.map(({ id, title }) => ({ id, title }))} />
          </aside>

          <article className="legal-prose min-w-0 rounded-[28px] border border-line bg-surface px-6 py-10 shadow-[0_30px_70px_-50px_var(--glass-shadow)] sm:px-12 sm:py-14">
            {sections.map((section, i) => (
              <section key={section.id} id={section.id} className="scroll-mt-28">
                <h2>
                  <span className="me-3 font-sans text-[0.9rem] font-semibold text-accent tabular-nums dark:text-tagline">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {section.title}
                </h2>
                {section.content}
              </section>
            ))}
            <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-8 text-[13px]">
              <span className="text-foreground-subtle">{updated}</span>
              <span className="flex flex-wrap gap-5">
                <Link href={localeHref(locale, "/terms")} className="!no-underline">
                  {t.footer.terms}
                </Link>
                <Link href={localeHref(locale, "/privacy")} className="!no-underline">
                  {t.footer.privacy}
                </Link>
                <Link href={localeHref(locale, "/support")} className="!no-underline">
                  {t.footer.support}
                </Link>
              </span>
            </div>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
