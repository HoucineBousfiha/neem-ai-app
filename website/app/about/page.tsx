import type { Metadata } from "next";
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
import { images } from "@/lib/imagekit";
import { maker } from "@/lib/site";

export const metadata: Metadata = {
  title: "About us",
  description: "Why Neem exists, what guides it, and who builds it.",
};

// Facts checked against the app: languages (src/i18n), the free simulation and Neem Plus (PLAN.md §3),
// no advertising or analytics SDKs (package.json).
const FACTS = [
  { value: "3", label: "languages: English, French and Arabic" },
  { value: "90", label: "days of skin journey, previewed" },
  { value: "0", label: "selfies needed, and no ads" },
];

const PRINCIPLES = [
  {
    Icon: SparklesIcon,
    title: "Honest AI",
    body: "Neem reads the label and stays conservative when the evidence is thin. Every result is a preview, not a promise or a diagnosis.",
  },
  {
    Icon: ShieldIcon,
    title: "Private by design",
    body: "No photos of you: simulations use AI face models. No ads, no data sales, and you can delete everything from the app.",
  },
  {
    Icon: HeartIcon,
    title: "Calm, not pushy",
    body: "One clear flow from your skin to a routine, gentle reminders, and a free simulation before any subscription.",
  },
  {
    Icon: GlobeIcon,
    title: "Made for everyone",
    body: "English, French and Arabic with full right-to-left layout, and light and dark modes, from day one.",
  },
];

export default function AboutPage() {
  return (
    <>
      <Navbar />
      <main>
        <header className="relative overflow-hidden">
          <Backdrop src={images.heroBackdrop} preload imageClassName="object-cover object-[80%_40%] opacity-70" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/30" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas" />
          <div className="relative mx-auto max-w-[1180px] px-6 pt-36 pb-14 sm:pt-44 sm:pb-20">
            <p className="text-[12px] font-semibold tracking-[0.16em] text-tagline uppercase">About Neem</p>
            <h1 className="mt-4 max-w-[760px] font-display text-[42px] leading-[1.06] font-semibold tracking-[-0.02em] text-heading sm:text-[58px]">
              <WordReveal text={"See it before\nyou try it."} play />
            </h1>
            <Reveal delay={0.35}>
              <p className="mt-5 max-w-[600px] text-[16.5px] leading-relaxed text-foreground-muted">
                Choosing skincare usually means buying a product, waiting weeks and hoping. Neem lets you preview how a product could work
                for your skin first, so you can decide with more confidence and less guesswork.
              </p>
            </Reveal>
          </div>
        </header>

        {/* Key facts */}
        <section className="mx-auto max-w-[1180px] px-6">
          <ul className="grid gap-4 sm:grid-cols-3">
            {FACTS.map((fact, i) => (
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
            <WordReveal text="What guides us" />
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {PRINCIPLES.map(({ Icon, title, body }, i) => (
              <Reveal key={title} delay={i * 0.08}>
                <article className="glass glass-sheen h-full rounded-[26px] p-7">
                  <span className="glass-lite flex size-11 items-center justify-center rounded-full text-mark">
                    <Icon size={20} />
                  </span>
                  <h3 className="mt-5 font-display text-[22px] font-semibold text-heading">{title}</h3>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-foreground-muted">{body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* The maker */}
        <section className="mx-auto max-w-[1180px] px-6 pb-20 sm:pb-24">
          <h2 className="font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.015em] text-heading sm:text-[40px]">
            <WordReveal text="Who builds Neem" />
          </h2>
          <Reveal delay={0.15}>
            <article className="glass glass-sheen mt-10 grid gap-8 rounded-[30px] p-7 sm:grid-cols-[200px_1fr] sm:p-10">
              <div className="relative mx-auto size-[180px] sm:mx-0 sm:size-[200px]">
                <div className="relative size-full overflow-hidden rounded-[28px] bg-surface-muted ring-1 ring-white/70 dark:ring-white/10">
                  <Image src={maker.photo} alt={maker.name} fill sizes="400px" className="object-cover" />
                </div>
                {/* The Neem mark as a small badge on the portrait's corner. */}
                <span className="glass absolute -right-3 -bottom-3 flex size-12 items-center justify-center rounded-2xl">
                  <NeemMark size={28} />
                </span>
              </div>

              <div>
                <h3 className="font-display text-[30px] leading-tight font-semibold text-heading">{maker.name}</h3>
                <p className="mt-1 text-[14.5px] font-medium text-mark">{maker.role}</p>
                <p className="mt-2 flex items-center gap-1.5 text-[13.5px] text-foreground-muted">
                  <MapPinIcon size={15} className="text-mark" /> {maker.location}
                </p>
                <p className="mt-5 max-w-[620px] text-[15px] leading-relaxed text-foreground-muted">
                  Neem is designed, built and maintained by one independent developer: the app, the AI pipeline and this website. Every
                  screen is made with the same care in three languages, in light and dark, and every result is meant to be honest about
                  what it is.
                </p>

                <ul className="mt-6 flex flex-wrap gap-2.5">
                  <li>
                    <a
                      href={`mailto:${maker.email}`}
                      className="btn-primary inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13.5px] font-semibold transition-[filter] hover:brightness-110">
                      <MailIcon size={16} /> {maker.email}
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
                Neem is not a medical device and doesn’t give medical advice. For a skin condition, please see a dermatologist.
              </p>
              <Link
                href="/contact"
                className="glass-lite inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[13.5px] font-semibold text-heading">
                Contact us <ArrowRightIcon size={15} />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
    </>
  );
}
