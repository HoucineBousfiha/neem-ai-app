"use client";

import { motion } from "motion/react";

import { NeemLeaf } from "@/components/brand";
import { CheckIcon } from "@/components/icons";
import { CountUp, EASE_OUT, Reveal, TiltCard } from "@/components/motion";

import { ScanIllustration } from "./scan-illustration";
import { SimulationsIllustration } from "./simulations-illustration";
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
                Describe your skin in your own words, typed or spoken, or select from concern chips. AI turns it into a detailed skin profile.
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

        {/* Neem AI assistant (Neem Plus) */}
        <Reveal delay={0.2} className="lg:col-span-2">
          <TiltCard max={3}>
            <article className="glass glass-sheen grid h-full gap-8 overflow-hidden rounded-[28px] p-7 sm:p-9 md:grid-cols-[1fr_1.1fr] md:items-center">
              <div>
                <span className="glass-lite inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold text-mark">
                  <NeemLeaf size={13} /> Neem Plus
                </span>
                <h3 className="mt-4 font-display text-[26px] font-semibold text-heading">Neem AI, your skincare assistant</h3>
                <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-foreground-muted">
                  Ask about your skin, a product you scanned, today’s routine or a past simulation. Neem already knows them, answers in a few
                  words, and can start a simulation or update a routine once you confirm.
                </p>
                <ul className="mt-5 space-y-2.5 text-[14px] text-foreground">
                  {["Answers from your own skin profile and products", "Acts only when you tap Confirm", "Save the conversations you want to keep"].map(
                    (item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckIcon size={16} className="mt-0.5 shrink-0 text-mark" />
                        {item}
                      </li>
                    ),
                  )}
                </ul>
                <p className="mt-6 text-[10.5px] text-foreground-subtle">General skincare information, not medical advice.</p>
              </div>

              {/* A conversation in miniature: inner panels, never glass on glass. */}
              <motion.div
                className="reveal border-line flex flex-col gap-3 rounded-[22px] border bg-surface/60 p-5 dark:bg-surface/50"
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                variants={{ show: { transition: { staggerChildren: 0.35, delayChildren: 0.3 } } }}
              >
                <ChatLine side="end">Can I simulate the serum I scanned?</ChatLine>
                <ChatLine side="start">Yes. It targets your dark spots. Want me to start a 90-day simulation?</ChatLine>
                <motion.div
                  variants={CHAT_ITEM}
                  className="ms-9 rounded-[18px] border-line border bg-surface/90 p-4 shadow-[0_12px_28px_-20px_var(--glass-shadow)]"
                >
                  <p className="font-display text-[15px] font-semibold text-heading">Start a simulation</p>
                  <p className="mt-0.5 text-[12px] text-foreground-muted">On your current skin profile. Ready in about a minute.</p>
                  <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-brand to-[#125A35] px-4 py-1.5 text-[12.5px] font-semibold text-[#F7F2E8]">
                    Confirm <CheckIcon size={13} />
                  </span>
                </motion.div>
              </motion.div>
            </article>
          </TiltCard>
        </Reveal>

        {/* Simulations, History and the Skincare Report */}
        <Reveal delay={0.1} className="lg:col-span-2">
          <TiltCard max={3}>
            <article className="glass glass-sheen grid h-full gap-8 overflow-hidden rounded-[28px] p-7 sm:p-9 md:grid-cols-[1.15fr_1fr] md:items-center">
              <SimulationsIllustration />
              <div>
                <h3 className="font-display text-[26px] font-semibold text-heading">Your simulations, always at hand</h3>
                <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-foreground-muted">
                  Every simulation stays in your History. Slide between Day 0 and Day 90, follow the timeline, and download your
                  Skincare Report to keep.
                </p>
                <ul className="mt-5 space-y-2.5 text-[14px] text-foreground">
                  {["Before and after, side by side", "A Skincare Report for each simulation", "On your Home Screen with the Neem widget"].map(
                    (item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckIcon size={16} className="mt-0.5 shrink-0 text-mark" />
                        {item}
                      </li>
                    ),
                  )}
                </ul>
                <p className="mt-6 text-[10.5px] text-foreground-subtle">AI-generated previews, not medical advice. Real results vary.</p>
              </div>
            </article>
          </TiltCard>
        </Reveal>
      </div>
    </section>
  );
}

const CHAT_ITEM = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_OUT } },
};

/** One message in the assistant mock-up: the user's in forest at the end, Neem's in a light bubble with its leaf. */
function ChatLine({ side, children }: { side: "start" | "end"; children: React.ReactNode }) {
  if (side === "end") {
    return (
      <motion.p
        variants={CHAT_ITEM}
        className="max-w-[80%] self-end rounded-[18px] rounded-ee-[6px] bg-gradient-to-b from-brand to-[#125A35] px-4 py-2.5 text-[13.5px] text-[#F7F2E8]"
      >
        {children}
      </motion.p>
    );
  }
  return (
    <motion.div variants={CHAT_ITEM} className="flex max-w-[92%] items-end gap-2">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border-line border bg-surface">
        <NeemLeaf size={15} />
      </span>
      <p className="rounded-[18px] rounded-es-[6px] border-line border bg-surface/90 px-4 py-2.5 text-[13.5px] text-foreground">
        {children}
      </p>
    </motion.div>
  );
}
