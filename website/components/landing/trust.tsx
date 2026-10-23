"use client";

import { motion } from "motion/react";

import { FlaskIcon, HeartIcon, ShieldIcon } from "@/components/icons";
import { useLocale } from "@/components/locale";
import { Reveal, riseChild, staggerInView, WordReveal } from "@/components/motion";
import { images } from "@/lib/imagekit";

import { Backdrop, PrimaryLink } from "./parts";

// Titles and text per language: trust.pillars in lib/i18n/dict.
const PILLAR_ICONS = [ShieldIcon, FlaskIcon, HeartIcon];

/** "More than an app": the droplet photo band with the three honesty pillars. */
export function Trust() {
  const { t } = useLocale();
  return (
    <section className="relative px-6 pb-20 sm:pb-24">
      <motion.div
        className="reveal border-line relative mx-auto max-w-[1180px] overflow-hidden rounded-[32px] border"
        initial={{ opacity: 0, clipPath: "inset(8% 6% 8% 6% round 32px)" }}
        whileInView={{ opacity: 1, clipPath: "inset(0% 0% 0% 0% round 32px)" }}
        viewport={{ once: true, margin: "0px 0px -15% 0px" }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}>
        <Backdrop src={images.footerBackdrop} className="rtl:-scale-x-100" imageClassName="object-cover object-left" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-canvas/50 to-canvas/80 rtl:bg-gradient-to-l"
        />
        <div className="relative grid items-center gap-10 px-7 py-12 sm:px-12 md:grid-cols-[1fr_1.2fr] md:pe-10 md:ps-[20%]">
          <div>
            <h2 className="font-display text-[30px] font-semibold leading-[1.15] text-heading sm:text-[34px]">
              <WordReveal text={t.trust.title} />
            </h2>
            <Reveal delay={0.4} y={16}>
              <p className="mt-3 text-[14.5px] text-foreground-muted">{t.trust.subtitle}</p>
            </Reveal>
            <Reveal delay={0.55} y={16} className="mt-6">
              <PrimaryLink href="/#download">{t.trust.cta}</PrimaryLink>
            </Reveal>
          </div>

          <motion.ul className="glass grid gap-6 rounded-[24px] p-6 sm:grid-cols-3 sm:gap-0 sm:p-7" {...staggerInView(0.14, 0.2)}>
            {t.trust.pillars.map(({ title, body }, i) => {
              const Icon = PILLAR_ICONS[i];
              return (
              <motion.li key={title} variants={riseChild} className="reveal flex gap-3 sm:flex-col sm:px-4">
                <span className="glass-lite flex size-10 shrink-0 items-center justify-center rounded-full text-mark">
                  <Icon size={19} />
                </span>
                <div>
                  <h3 className="text-[13.5px] font-semibold text-heading">{title}</h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-foreground-muted">{body}</p>
                </div>
              </motion.li>
              );
            })}
          </motion.ul>
        </div>
      </motion.div>
    </section>
  );
}
