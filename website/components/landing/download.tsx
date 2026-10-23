"use client";

import { motion } from "motion/react";

import { useLocale } from "@/components/locale";
import { Reveal, WordReveal } from "@/components/motion";
import { images } from "@/lib/imagekit";
import { site } from "@/lib/site";

import { Backdrop, StoreBadges } from "./parts";

const live = site.appStoreUrl.startsWith("http") || site.playStoreUrl.startsWith("http");

export function Download() {
  const { t } = useLocale();
  return (
    <section id="download" className="relative scroll-mt-28 px-6 pb-24">
      <motion.div
        className="reveal relative mx-auto max-w-[1180px] overflow-hidden rounded-[32px] bg-[#0C2417] shadow-[0_50px_100px_-50px_rgba(11,58,36,0.8)]"
        initial={{ opacity: 0, scale: 0.94, y: 40 }}
        whileInView={{ opacity: 1, scale: 1, y: 0 }}
        viewport={{ once: true, margin: "0px 0px -15% 0px" }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}>
        <Backdrop src={images.showcaseBackdrop} dim={false} className="rtl:-scale-x-100" imageClassName="object-cover object-right" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A2015]/90 via-[#0A2015]/50 to-transparent rtl:bg-gradient-to-l"
        />
        <div className="relative px-8 py-14 sm:px-14 sm:py-16">
          <h2 className="max-w-lg font-display text-[34px] leading-[1.1] font-semibold text-[#F5F2E7] sm:text-[44px]">
            <WordReveal text={t.download.title} stagger={0.05} />
          </h2>
          <Reveal delay={0.4} y={16}>
            <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-[#F5F2E7]/80">
              {t.download.body}
            </p>
          </Reveal>
          <Reveal delay={0.55} y={16}>
            <StoreBadges className="mt-8" onDark />
          </Reveal>
          {!live && <p className="mt-4 text-[12.5px] text-[#F5F2E7]/60">{t.download.soon}</p>}
        </div>
      </motion.div>
    </section>
  );
}
