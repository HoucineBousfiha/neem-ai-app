"use client";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { useRef } from "react";

import { FlaskIcon, SparklesIcon, UserIcon } from "@/components/icons";
import { useLocale } from "@/components/locale";
import { EASE_OUT, useIntroDone, WordReveal } from "@/components/motion";
import { dirOf, fmt } from "@/lib/i18n";

import { SplitCompare } from "./face-compare";
import { HeroLeaves } from "./hero-leaves";
import { StoreBadges } from "./parts";

const FEATURE_ICONS = [UserIcon, SparklesIcon, FlaskIcon];

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 26, filter: "blur(8px)" },
  transition: { duration: 1, ease: EASE_OUT, delay },
});

/**
 * Entrance (after the intro): the leaves settle from a slow zoom, the headline rises word by word,
 * then the copy, the store badges and the feature row; the phone swings in on a spring and its
 * compare line sweeps once to show it can be dragged. On scroll, the layers part at different
 * speeds: leaves drift, the copy lifts and fades, the phone rises and turns away.
 */
export function Hero() {
  const { t } = useLocale();
  const play = useIntroDone();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const progress = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.4 });
  const depth = reduce ? 0 : 1;

  const bgY = useTransform(progress, [0, 1], [0, 140 * depth]);
  const copyY = useTransform(progress, [0, 1], [0, -90 * depth]);
  const copyOpacity = useTransform(progress, [0, 0.75], [1, 0]);
  const phoneY = useTransform(progress, [0, 1], [0, -170 * depth]);
  const phoneRotate = useTransform(progress, [0, 1], [0, -7 * depth]);
  const phoneTilt = useTransform(progress, [0, 1], [0, 14 * depth]);

  const show = play ? { opacity: 1, y: 0, filter: "blur(0px)" } : undefined;

  return (
    <section ref={ref} className="relative flex overflow-hidden lg:min-h-svh lg:items-center">
      {/* The layered leaf scene: leaves glide in with the entrance and drift away on scroll. Bright
          cream art, so it fades back in dark mode; it dissolves into the page at the bottom. */}
      <motion.div
        className="reveal absolute inset-0 [mask-image:linear-gradient(to_bottom,black_0%,black_78%,transparent_100%)]"
        style={{ y: bgY }}
        initial={{ opacity: 0 }}
        animate={play ? { opacity: 1 } : undefined}
        transition={{ duration: 0.9, ease: EASE_OUT }}>
        <div className="absolute inset-0 dark:opacity-[0.16] dark:saturate-[0.85]">
          <HeroLeaves play={play} heroRef={ref} />
        </div>
      </motion.div>
      {/* Brighter cream behind the headline, fading out toward the leaves, and a soft fade into the next section. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_18%_45%,var(--canvas)_0%,transparent_70%)] opacity-80"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-canvas" />

      <div className="relative mx-auto grid w-full max-w-[1180px] items-center gap-14 px-6 pt-36 pb-20 sm:pt-40 lg:grid-cols-[1.25fr_1fr] lg:gap-4 lg:pt-28 lg:pb-12">
        <motion.div style={{ y: copyY, opacity: copyOpacity }}>
          <h1 className="font-display text-[46px] leading-[1.02] font-semibold tracking-[-0.025em] text-heading sm:text-[64px] lg:text-[70px] xl:text-[76px]">
            <WordReveal text={t.hero.headline} play={play} delay={0.15} stagger={0.09} />
          </h1>
          <motion.p
            className="reveal mt-6 max-w-[430px] text-[17px] leading-[1.6] text-foreground sm:text-[19px]"
            {...rise(0.75)}
            animate={show}>
            {t.hero.subtitle}
          </motion.p>

          <motion.div className="reveal" {...rise(0.95)} animate={show}>
            <StoreBadges className="mt-9" />
          </motion.div>

          <ul className="mt-12 flex max-w-[460px] items-stretch">
            {t.hero.features.map((label, i) => {
              const Icon = FEATURE_ICONS[i];
              return (
              <motion.li
                key={label[0]}
                className="reveal flex flex-1 items-center gap-2 sm:gap-3"
                {...rise(1.15 + i * 0.12)}
                animate={show}>
                {i > 0 && (
                  <motion.span
                    aria-hidden="true"
                    className="me-1.5 h-9 w-px origin-top bg-line sm:me-4"
                    initial={{ scaleY: 0 }}
                    animate={play ? { scaleY: 1 } : undefined}
                    transition={{ duration: 0.8, ease: EASE_OUT, delay: 1.3 + i * 0.12 }}
                  />
                )}
                <Icon size={20} className="shrink-0 text-mark sm:size-[22px]" />
                <span className="text-[11.5px] leading-tight whitespace-nowrap text-foreground-muted sm:text-[12.5px]">
                  {label[0]}
                  <br />
                  {label[1]}
                </span>
              </motion.li>
              );
            })}
          </ul>
        </motion.div>

        <motion.div style={{ y: phoneY, rotate: phoneRotate, rotateX: phoneTilt, transformPerspective: 1200 }}>
          <PhoneMockup play={play} />
        </motion.div>
      </div>
    </section>
  );
}

/** An iPhone drawn in CSS, showing the Day 0 / Day 90 compare from the app's welcome screen. */
function PhoneMockup({ play }: { play: boolean }) {
  const { locale, t } = useLocale();
  // The day labels slide in from outside the phone: mirrored in Arabic, where Day 0 sits on the right.
  const side = dirOf(locale) === "rtl" ? -1 : 1;
  return (
    <div className="relative mx-auto w-full max-w-[420px] lg:me-0" style={{ perspective: 1400 }}>
      <motion.div
        className="reveal relative mx-auto w-[min(76vw,300px,calc((100svh-190px)*0.46))]"
        initial={{ opacity: 0, y: 120, rotateY: -28, rotateX: 14, scale: 0.88 }}
        animate={play ? { opacity: 1, y: 0, rotateY: 0, rotateX: 0, scale: 1 } : undefined}
        transition={{ type: "spring", stiffness: 60, damping: 16, mass: 1.1, delay: 0.35 }}>
        {/* Glass day labels over the phone's edges, layered above it, as in the design. */}
        <motion.span
          className="glass reveal absolute top-[22%] -start-10 z-20 rounded-full px-4 py-1.5 text-[13px] font-semibold text-heading sm:-start-12"
          initial={{ opacity: 0, scale: 0.6, x: 24 * side }}
          animate={play ? { opacity: 1, scale: 1, x: 0 } : undefined}
          transition={{ type: "spring", stiffness: 220, damping: 16, delay: 1.25 }}>
          {fmt(t.day, { n: 0 })}
        </motion.span>
        <motion.span
          className="glass reveal absolute top-[22%] -end-10 z-20 rounded-full px-4 py-1.5 text-[13px] font-semibold text-heading sm:-end-12"
          initial={{ opacity: 0, scale: 0.6, x: -24 * side }}
          animate={play ? { opacity: 1, scale: 1, x: 0 } : undefined}
          transition={{ type: "spring", stiffness: 220, damping: 16, delay: 1.4 }}>
          {fmt(t.day, { n: 90 })}
        </motion.span>
        <div>
          <div className="rounded-[54px] bg-gradient-to-b from-[#2a2d30] to-[#121416] p-[9px] shadow-[0_36px_70px_-38px_rgba(11,58,36,0.4),0_14px_30px_-18px_rgba(0,0,0,0.22),inset_0_0_0_1.5px_rgba(255,255,255,0.12)]">
            <div className="relative aspect-[9/19.2] overflow-hidden rounded-[45px] bg-[#EAE3D6] [container-type:inline-size]">
              <SplitCompare className="absolute inset-0" demo={play} />

              {/* A sheen that sweeps across the screen glass once the phone lands. */}
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                initial={{ x: "-160%" }}
                animate={play ? { x: "320%" } : undefined}
                transition={{ duration: 1.6, ease: "easeInOut", delay: 1.1 }}
              />

              {/* Status bar: time, Dynamic Island and icons in one row, sized in container units so
                  it keeps the iPhone's proportions at any phone size. */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 grid grid-cols-[1fr_auto_1fr] items-center px-[7.5%] pt-[3.4%] text-[#0B1A12]"
                style={{ fontSize: "4.9cqw" }}>
                <span className="ps-[2.5cqw] font-semibold tracking-[-0.01em]">9:41</span>
                <motion.div
                  className="h-[8.8cqw] rounded-full bg-black"
                  initial={{ width: "8.8cqw" }}
                  animate={play ? { width: "30cqw" } : undefined}
                  transition={{ type: "spring", stiffness: 180, damping: 18, delay: 0.9 }}
                />
                <span className="flex items-center justify-end gap-[1.6cqw] pe-[1.5cqw]" aria-hidden="true">
                  <svg viewBox="0 0 17 11" fill="currentColor" style={{ width: "5.4cqw" }}>
                    <rect x="0" y="7" width="3" height="4" rx="1" />
                    <rect x="4.5" y="5" width="3" height="6" rx="1" />
                    <rect x="9" y="2.5" width="3" height="8.5" rx="1" />
                    <rect x="13.5" y="0" width="3" height="11" rx="1" />
                  </svg>
                  <svg viewBox="0 0 24 11" fill="none" style={{ width: "7.6cqw" }}>
                    <rect x="0.5" y="0.5" width="20" height="10" rx="3" stroke="currentColor" opacity="0.5" />
                    <rect x="2" y="2" width="17" height="7" rx="1.8" fill="currentColor" />
                    <rect x="22" y="3.5" width="1.5" height="4" rx="0.75" fill="currentColor" opacity="0.5" />
                  </svg>
                </span>
              </div>

              {/* The app's day slider, in glass, at the bottom of the screen. */}
              <motion.div
                className="reveal pointer-events-none absolute inset-x-4 bottom-5"
                initial={{ opacity: 0, y: 24 }}
                animate={play ? { opacity: 1, y: 0 } : undefined}
                transition={{ duration: 0.9, ease: EASE_OUT, delay: 1.2 }}>
                <div className="flex items-center justify-between rounded-full border border-white/70 bg-white/55 px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-xl">
                  {["0", "30", "60", "90"].map((d, i) => (
                    <span key={d} className="flex items-center gap-1.5">
                      <span
                        className={`block rounded-full ${i === 0 ? "size-3 bg-[#1F6B40] ring-2 ring-white" : "size-1.5 bg-[#0B3A24]/35"}`}
                      />
                      <span className="text-[10px] font-semibold text-[#0B3A24]/70">{d}</span>
                    </span>
                  ))}
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
