"use client";

import { motion } from "motion/react";
import Link from "next/link";

import { ArrowRightIcon, CheckIcon } from "@/components/icons";
import { Reveal, riseChild, staggerInView, TiltCard } from "@/components/motion";

import { SectionHeading } from "./parts";

// Follows the app's Free vs Plus table (paywall), in the same order. Compare side by side is left out
// here until it ships: the site only lists what the app does today. Prices come from the App Store /
// Google Play in the user's currency, so the site doesn't quote them.
const FREE = ["1 AI skin simulation", "Day 0 & Day 90 preview", "Skin profile and product analysis", "Routines and reminders"];
const PLUS = [
  "Unlimited simulations (fair use)",
  "Full timeline: Day 0, 30, 60 & 90",
  "Neem AI skincare assistant",
  "Skincare Report as a PDF",
];

export function Pricing() {
  return (
    <section id="pricing" className="relative scroll-mt-6 py-20 sm:py-24">
      <div className="mx-auto max-w-[1180px] px-6">
        <SectionHeading title="Simple plans. Real value." subtitle="Start free. Upgrade when you want the full journey." />

        <motion.div className="mx-auto mt-14 grid max-w-[880px] gap-5 md:grid-cols-2" {...staggerInView(0.16)}>
          <motion.div variants={riseChild} className="reveal">
            <TiltCard max={5}>
              <article className="glass glass-sheen flex h-full flex-col rounded-[28px] p-8">
                <h3 className="font-display text-[24px] font-semibold text-heading">Free</h3>
                <p className="mt-1 text-[13.5px] text-foreground-muted">Your first simulation, on us.</p>
                <ul className="mt-7 space-y-3.5">
                  {FREE.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-[14px] text-foreground">
                      <CheckIcon size={17} className="mt-0.5 shrink-0 text-mark" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/#download"
                  className="glass mt-auto flex items-center justify-center gap-2 rounded-full py-3 text-[14px] font-semibold text-heading transition-transform [margin-top:2.5rem] active:scale-[0.98]">
                  Get started <ArrowRightIcon size={16} />
                </Link>
              </article>
            </TiltCard>
          </motion.div>

          <motion.div variants={riseChild} className="reveal">
            <TiltCard max={5}>
              <article className="relative flex h-full flex-col overflow-hidden rounded-[28px] bg-gradient-to-b from-[#1F6B40] to-[#0E4227] p-8 text-[#F7F2E8] shadow-[0_40px_80px_-36px_rgba(11,58,36,0.75)] ring-1 ring-white/10">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-white/10 blur-3xl"
                />
                {/* A slow band of light that sweeps across the Plus card. */}
                <motion.div
                  aria-hidden="true"
                  className="via-white/12 pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent to-transparent"
                  initial={{ x: "-150%" }}
                  animate={{ x: "400%" }}
                  transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity, repeatDelay: 3.5 }}
                />
                <div className="relative flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-[24px] font-semibold">Neem Plus</h3>
                    <p className="mt-1 text-[13.5px] text-[#F7F2E8]/75">Monthly · Annual</p>
                  </div>
                  <span className="rounded-full border border-[#E3C98A]/40 bg-[#163A27]/60 px-3 py-1 text-[11px] font-semibold text-[#E3C98A]">
                    Annual: best value
                  </span>
                </div>
                <ul className="relative mt-7 space-y-3.5">
                  {PLUS.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-[14px]">
                      <CheckIcon size={17} className="mt-0.5 shrink-0 text-[#B9CC9F]" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/#download"
                  className="relative mt-10 flex items-center justify-center gap-2 rounded-full bg-[#F7F2E8] py-3 text-[14px] font-semibold text-[#062E1A] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] transition-transform active:scale-[0.98]">
                  Choose plan <ArrowRightIcon size={16} />
                </Link>
              </article>
            </TiltCard>
          </motion.div>
        </motion.div>

        <Reveal delay={0.3} y={12}>
          <p className="mx-auto mt-6 max-w-xl text-center text-[12.5px] leading-relaxed text-foreground-subtle">
            Prices are shown in the app in your local currency. Neem Plus is billed through the App Store or Google Play and renews
            automatically until cancelled. Cancel anytime in your store account settings.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
