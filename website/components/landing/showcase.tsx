"use client";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { useRef } from "react";

import { useLocale } from "@/components/locale";
import { Reveal, WordReveal } from "@/components/motion";
import { images } from "@/lib/imagekit";

import { TimelineViewer } from "./timeline-viewer";
import { Backdrop, GlassLink } from "./parts";

/**
 * Dark leaf band: "See your skin's possible future." Scrolling through it tilts the glass frame
 * upright, drifts the leaves behind it, and plays the face from Day 0 to Day 90.
 */
export function Showcase() {
  const { t } = useLocale();
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const progress = useSpring(scrollYProgress, { stiffness: 80, damping: 22, mass: 0.5 });
  const depth = reduce ? 0 : 1;

  const bgY = useTransform(progress, [0, 1], [-60 * depth, 60 * depth]);
  const frameScale = useTransform(progress, [0.05, 0.4], [1 - 0.12 * depth, 1]);
  const frameTilt = useTransform(progress, [0.05, 0.4], [18 * depth, 0]);
  const frameY = useTransform(progress, [0.05, 0.4], [80 * depth, 0]);
  // The timeline plays while the frame sits in the middle of the screen.
  const dayProgress = useTransform(scrollYProgress, [0.38, 0.66], [0, 1]);

  return (
    <section ref={ref} className="relative overflow-hidden bg-[#0C2417]">
      {/* Already a dark photo: shown as is in both themes. */}
      <motion.div className="absolute -inset-y-16 inset-x-0" style={{ y: bgY }}>
        <Backdrop src={images.showcaseBackdrop} dim={false} className="rtl:-scale-x-100" imageClassName="object-cover object-right" />
      </motion.div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A2015]/85 via-[#0A2015]/35 to-transparent rtl:bg-gradient-to-l"
      />

      <div className="relative mx-auto grid max-w-[1180px] items-center gap-12 px-6 py-20 lg:grid-cols-[0.85fr_1.4fr] lg:py-28">
        <div>
          <h2 className="font-display text-[38px] leading-[1.08] font-semibold tracking-[-0.015em] text-[#F5F2E7] sm:text-[50px]">
            <WordReveal text={t.showcase.title} />
          </h2>
          <Reveal delay={0.35}>
            <p className="mt-5 max-w-[400px] text-[16px] leading-relaxed text-[#F5F2E7]/80">
              {t.showcase.body}
            </p>
          </Reveal>
          <Reveal delay={0.5} className="mt-8">
            <GlassLink href="/#download" onPhoto>
              {t.showcase.cta}
            </GlassLink>
          </Reveal>
        </div>

        {/* Glass frame around the photo: a rim of light over the dark leaves. */}
        <motion.div style={{ scale: frameScale, rotateX: frameTilt, y: frameY, transformPerspective: 1200 }}>
          <div className="rounded-[32px] border border-white/25 bg-[#0E2A19]/35 p-3 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.3)] backdrop-blur-2xl sm:p-4">
            <TimelineViewer scrollProgress={dayProgress} />
            <p className="px-1 pt-3 text-[11.5px] text-white/60">
              {t.showcase.note}
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
