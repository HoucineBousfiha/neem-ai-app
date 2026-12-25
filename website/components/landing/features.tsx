"use client";

import { motion } from "motion/react";

import { NeemMark } from "@/components/brand";
import { CheckIcon } from "@/components/icons";
import { useLocale } from "@/components/locale";
import { CountUp, EASE_OUT, Reveal, TiltCard } from "@/components/motion";

import { ScanIllustration } from "./scan-illustration";
import { SimulationsIllustration } from "./simulations-illustration";
import { SkinProfileIllustration } from "./skin-profile-illustration";

// The sample relevance per concern (labels: features.scan.rows in lib/i18n/dict).
const RELEVANCE = [85, 78, 72, 60];

export function Features() {
  const { t } = useLocale();
  const f = t.features;
  return (
    <section id="features" className="relative scroll-mt-6 py-20 sm:py-24">
      <div className="mx-auto grid max-w-[1180px] gap-5 px-6 lg:grid-cols-2">
        {/* Smart product scan */}
        <Reveal>
          <TiltCard max={4}>
            <article className="glass glass-sheen grid h-full gap-8 overflow-hidden rounded-[28px] p-7 sm:grid-cols-[1fr_1.05fr] sm:p-9">
              <div className="flex flex-col">
                <h3 className="font-display text-[26px] font-semibold text-heading">{f.scan.title}</h3>
                <p className="mt-3 text-[14.5px] leading-relaxed text-foreground-muted">{f.scan.body}</p>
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
                  <span className="text-[12px] font-medium text-foreground-muted">{f.scan.relevance}</span>
                  <span className="flex items-center gap-1 rounded-full bg-highlight px-2 py-0.5 text-[10.5px] font-semibold text-mark">
                    <CheckIcon size={11} /> {f.scan.verified}
                  </span>
                </div>
                <p className="mt-1 font-display text-[34px] font-semibold text-heading">
                  <CountUp to={8.5} decimals={1} />
                  <span className="text-[18px] text-foreground-subtle">/10</span>
                </p>
                <ul className="mt-4 space-y-3.5">
                  {RELEVANCE.map((value, i) => (
                    <li key={i}>
                      <div className="flex justify-between text-[12px]">
                        <span className="text-foreground">{f.scan.rows[i]}</span>
                        <span className="font-medium text-foreground-muted">{value}%</span>
                      </div>
                      <div className="bg-mark/12 mt-1.5 h-[5px] rounded-full">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-brand to-mark"
                          initial={{ width: "0%" }}
                          whileInView={{ width: `${value}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 1.3, ease: EASE_OUT, delay: 0.4 + i * 0.12 }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-5 text-[10.5px] leading-snug text-foreground-subtle">{f.scan.note}</p>
              </div>
            </article>
          </TiltCard>
        </Reveal>

        {/* Your skin profile */}
        <Reveal delay={0.15}>
          <TiltCard max={4}>
            <article className="glass glass-sheen flex h-full flex-col rounded-[28px] p-7 sm:p-9">
              <h3 className="font-display text-[26px] font-semibold text-heading">{f.profile.title}</h3>
              <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-foreground-muted">{f.profile.body}</p>

              <div className="mt-7">
                <SkinProfileIllustration />
              </div>

              <div className="mt-auto pt-6">
                <p className="text-[10.5px] text-foreground-subtle">{f.profile.note}</p>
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
                  <NeemMark size={16} plus /> Neem Plus
                </span>
                <h3 className="mt-4 font-display text-[26px] font-semibold text-heading">{f.assistant.title}</h3>
                <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-foreground-muted">{f.assistant.body}</p>
                <ul className="mt-5 space-y-2.5 text-[14px] text-foreground">
                  {f.assistant.bullets.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckIcon size={16} className="mt-0.5 shrink-0 text-mark" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-[10.5px] text-foreground-subtle">{f.assistant.note}</p>
              </div>

              {/* A conversation in miniature: inner panels, never glass on glass. */}
              <motion.div
                className="reveal border-line flex flex-col gap-3 rounded-[22px] border bg-surface/60 p-5 dark:bg-surface/50"
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                variants={{ show: { transition: { staggerChildren: 0.35, delayChildren: 0.3 } } }}
              >
                <ChatLine side="end">{f.assistant.user}</ChatLine>
                <ChatLine side="start">{f.assistant.reply}</ChatLine>
                <motion.div
                  variants={CHAT_ITEM}
                  className="ms-9 rounded-[18px] border-line border bg-surface/90 p-4 shadow-[0_12px_28px_-20px_var(--glass-shadow)]"
                >
                  <p className="font-display text-[15px] font-semibold text-heading">{f.assistant.cardTitle}</p>
                  <p className="mt-0.5 text-[12px] text-foreground-muted">{f.assistant.cardBody}</p>
                  <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-brand to-[#125A35] px-4 py-1.5 text-[12.5px] font-semibold text-[#F7F2E8]">
                    {f.assistant.confirm} <CheckIcon size={13} />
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
                <h3 className="font-display text-[26px] font-semibold text-heading">{f.simulations.title}</h3>
                <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-foreground-muted">{f.simulations.body}</p>
                <ul className="mt-5 space-y-2.5 text-[14px] text-foreground">
                  {f.simulations.bullets.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckIcon size={16} className="mt-0.5 shrink-0 text-mark" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-[10.5px] text-foreground-subtle">{f.simulations.note}</p>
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
        <NeemMark size={18} />
      </span>
      <p className="rounded-[18px] rounded-es-[6px] border-line border bg-surface/90 px-4 py-2.5 text-[13.5px] text-foreground">
        {children}
      </p>
    </motion.div>
  );
}
