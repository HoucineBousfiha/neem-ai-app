import Image from "next/image";
import Link from "next/link";

import { NeemMark } from "@/components/brand";
import { Footer } from "@/components/footer";
import {
  ArrowRightIcon,
  GitHubLogo,
  GlobeIcon,
  HeartIcon,
  LinkedInLogo,
  MailIcon,
  MapPinIcon,
  ShieldIcon,
  SparklesIcon,
} from "@/components/icons";
import { Backdrop } from "@/components/landing/parts";
import { Reveal, WordReveal } from "@/components/motion";
import { Navbar } from "@/components/navbar";
import { getDict, localeHref, type Locale } from "@/lib/i18n";
import { images } from "@/lib/imagekit";
import { maker } from "@/lib/site";

// Facts checked against the app: languages (src/i18n), the free simulation and Neem Plus (PLAN.md §3),
// no advertising or analytics SDKs (package.json). Text per language: about in lib/i18n/dict.
const PRINCIPLE_ICONS = [SparklesIcon, ShieldIcon, HeartIcon, GlobeIcon];

export function AboutPage({ locale }: { locale: Locale }) {
  const t = getDict(locale).about;
  return (
    <>
      <Navbar />
      <main>
        <header className="relative overflow-hidden">
          <Backdrop src={images.heroBackdrop} preload imageClassName="object-cover object-[80%_40%] opacity-70" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/30" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas" />
          <div className="relative mx-auto max-w-[1180px] px-6 pt-36 pb-14 sm:pt-44 sm:pb-20">
            <p className="text-[12px] font-semibold tracking-[0.16em] text-tagline uppercase">{t.eyebrow}</p>
            <h1 className="mt-4 max-w-[760px] font-display text-[42px] leading-[1.06] font-semibold tracking-[-0.02em] text-heading sm:text-[58px]">
              <WordReveal text={t.title} play />
            </h1>
            <Reveal delay={0.35}>
              <p className="mt-5 max-w-[600px] text-[16.5px] leading-relaxed text-foreground-muted">
                {t.intro}
              </p>
            </Reveal>
          </div>
        </header>

        {/* Key facts */}
        <section className="mx-auto max-w-[1180px] px-6">
          <ul className="grid gap-4 sm:grid-cols-3">
            {t.facts.map((fact, i) => (
              <Reveal key={fact.label} delay={i * 0.1}>
                <li className="glass glass-sheen rounded-[24px] p-6">
                  <p className="font-display text-[44px] leading-none font-semibold text-heading">{fact.value}</p>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-foreground-muted">{fact.label}</p>
                </li>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* Principles */}
        <section className="mx-auto max-w-[1180px] px-6 py-20 sm:py-24">
          <h2 className="font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.015em] text-heading sm:text-[40px]">
            <WordReveal text={t.principlesTitle} />
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {t.principles.map(({ title, body }, i) => {
              const Icon = PRINCIPLE_ICONS[i];
              return (
              <Reveal key={title} delay={i * 0.08}>
                <article className="glass glass-sheen h-full rounded-[26px] p-7">
                  <span className="glass-lite flex size-11 items-center justify-center rounded-full text-mark">
                    <Icon size={20} />
                  </span>
                  <h3 className="mt-5 font-display text-[22px] font-semibold text-heading">{title}</h3>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-foreground-muted">{body}</p>
                </article>
              </Reveal>
              );
            })}
          </div>
        </section>

        {/* The maker */}
        <section className="mx-auto max-w-[1180px] px-6 pb-20 sm:pb-24">
          <h2 className="font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.015em] text-heading sm:text-[40px]">
            <WordReveal text={t.makerTitle} />
          </h2>
          <Reveal delay={0.15}>
            <article className="glass glass-sheen mt-10 grid gap-8 rounded-[30px] p-7 sm:grid-cols-[200px_1fr] sm:p-10">
              <div className="relative mx-auto size-[180px] sm:mx-0 sm:size-[200px]">
                <div className="relative size-full overflow-hidden rounded-[28px] bg-surface-muted ring-1 ring-white/70 dark:ring-white/10">
                  <Image src={maker.photo} alt={maker.name} fill sizes="400px" className="object-cover" />
                </div>
                {/* The Neem mark as a small badge on the portrait's corner. */}
                <span className="glass absolute -end-3 -bottom-3 flex size-12 items-center justify-center rounded-2xl">
                  <NeemMark size={28} />
                </span>
              </div>

              <div>
                <h3 className="font-display text-[30px] leading-tight font-semibold text-heading">{maker.name}</h3>
                <p className="mt-1 text-[14.5px] font-medium text-mark">{t.role}</p>
                <p className="mt-2 flex items-center gap-1.5 text-[13.5px] text-foreground-muted">
                  <MapPinIcon size={15} className="text-mark" /> {t.location}
                </p>
                <p className="mt-5 max-w-[620px] text-[15px] leading-relaxed text-foreground-muted">
                  {t.makerBody}
                </p>

                <ul className="mt-6 flex flex-wrap gap-2.5">
                  <li>
                    <a
                      href={`mailto:${maker.email}`}
                      className="btn-primary inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13.5px] font-semibold transition-[filter] hover:brightness-110">
                      <MailIcon size={16} /> <span dir="ltr">{maker.email}</span>
                    </a>
                  </li>
                  <li>
                    <a
                      href={maker.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-lite inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13.5px] font-semibold text-heading">
                      <GitHubLogo size={16} /> GitHub
                    </a>
                  </li>
                  <li>
                    <a
                      href={maker.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-lite inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13.5px] font-semibold text-heading">
                      <LinkedInLogo size={16} /> LinkedIn
                    </a>
                  </li>
                </ul>
              </div>
            </article>
          </Reveal>

          <Reveal delay={0.2}>
            <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-[24px] border border-line bg-surface/60 p-6 sm:flex-row sm:items-center dark:bg-surface/40">
              <p className="text-[14px] leading-relaxed text-foreground-muted">
                {t.notMedical}
              </p>
              <Link
                href={localeHref(locale, "/contact")}
                className="glass-lite inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[13.5px] font-semibold text-heading">
                {t.contact} <ArrowRightIcon size={15} className="rtl:-scale-x-100" />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
    </>
  );
}
