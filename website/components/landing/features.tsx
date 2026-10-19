"use client";

import { motion } from "motion/react";

import { CheckIcon } from "@/components/icons";
import { CountUp, EASE_OUT, Reveal, TiltCard } from "@/components/motion";

import { ScanIllustration } from "./scan-illustration";
import { SkinProfileIllustration } from "./skin-profile-illustration";

const RELEVANCE = [
  { label: "Acne", value: 85 },
  { label: "Dark spots", value: 78 },
  { label: "Oil control", value: 72 },
  { label: "Texture", value: 60 },
];


export function Features() {
  return (
    <section id="features" className="relative scroll-mt-6 py-20 sm:py-24">
      <div className="mx-auto grid max-w-[1180px] gap-5 px-6 lg:grid-cols-2">
        {/* Smart product scan */}
        <Reveal>
          <TiltCard max={4}>
            <article className="glass glass-sheen grid h-full gap-8 overflow-hidden rounded-[28px] p-7 sm:grid-cols-[1fr_1.05fr] sm:p-9">
              <div className="flex flex-col">
                <h3 className="font-display text-[26px] font-semibold text-heading">Smart product scan</h3>
                <p className="mt-3 text-[14.5px] leading-relaxed text-foreground-muted">
                  Let AI read the ingredients, understand the benefits, and measure how relevant the product is for your skin.
                </p>
                <motion.div
                  className="reveal mt-8 flex flex-1 items-end justify-center"
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.25 }}>
                  <ScanIllustration />
                </motion.div>
              </div>

              {/* Inside a glass card: a lighter inner panel, never glass on glass. */}
              <div className="border-line rounded-[22px] border bg-surface/70 p-5 shadow-[0_12px_30px_-20px_var(--glass-shadow)] dark:bg-surface/60">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-foreground-muted">Relevance score</span>
                  <span className="flex items-center gap-1 rounded-full bg-highlight px-2 py-0.5 text-[10.5px] font-semibold text-mark">
                    <CheckIcon size={11} /> Verified
                  </span>
                </div>
                <p className="mt-1 font-display text-[34px] font-semibold text-heading">
                  <CountUp to={8.5} decimals={1} />
                  <span className="text-[18px] text-foreground-subtle">/10</span>
                </p>
                <ul className="mt-4 space-y-3.5">
                  {RELEVANCE.map((row, i) => (
                    <li key={row.label}>
                      <div className="flex justify-between text-[12px]">
                        <span className="text-foreground">{row.label}</span>
                        <span className="font-medium text-foreground-muted">{row.value}%</span>
                      </div>
                      <div className="bg-mark/12 mt-1.5 h-[5px] rounded-full">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-brand to-mark"
                          initial={{ width: "0%" }}
                          whileInView={{ width: `${row.value}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 1.3, ease: EASE_OUT, delay: 0.4 + i * 0.12 }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-5 text-[10.5px] leading-snug text-foreground-subtle">
                  AI-based relevance from the label, not medical advice.
                </p>
              </div>
            </article>
          </TiltCard>
        </Reveal>

        {/* Your skin profile */}
        <Reveal delay={0.15}>
          <TiltCard max={4}>
            <article className="glass glass-sheen flex h-full flex-col rounded-[28px] p-7 sm:p-9">
              <h3 className="font-display text-[26px] font-semibold text-heading">Your skin profile</h3>
              <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-foreground-muted">
                Describe your skin in your own words, or select from concern chips. AI turns it into a detailed skin profile.
              </p>

              <div className="mt-7">
                <SkinProfileIllustration />
              </div>

              <div className="mt-auto pt-6">
                <p className="text-[10.5px] text-foreground-subtle">A cosmetic profile, not a medical diagnosis.</p>
              </div>
            </article>
          </TiltCard>
        </Reveal>
      </div>
    </section>
  );
}
