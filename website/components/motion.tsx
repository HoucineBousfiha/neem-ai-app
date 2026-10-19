"use client";

import {
  animate,
  MotionConfig,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// The site's motion language: slow, soft and physical. Things rise out of a light blur, settle on
// springs, and respond to the pointer like glass. Everything respects Reduce Motion.

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const SPRING = { type: "spring", stiffness: 120, damping: 20, mass: 0.9 } as const;

/** Reduce Motion: transforms are skipped, only fades remain. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

// ---------- First-visit intro hand-off ----------

const INTRO_EVENT = "neem:intro-done";


export function markIntroDone() {
  document.documentElement.dataset.introDone = "1";
  window.dispatchEvent(new Event(INTRO_EVENT));
}

function subscribeIntro(onChange: () => void) {
  window.addEventListener(INTRO_EVENT, onChange);
  return () => window.removeEventListener(INTRO_EVENT, onChange);
}
const readIntro = () => document.documentElement.dataset.intro === "skip" || !!document.documentElement.dataset.introDone;

/** True once the intro has finished (or was skipped): the hero's entrance waits for it. */
export function useIntroDone() {
  return useSyncExternalStore(subscribeIntro, readIntro, () => false);
}

// ---------- Scroll reveals ----------

const VIEWPORT = { once: true, margin: "0px 0px -12% 0px" } as const;

/** Rises out of a soft blur when it scrolls into view. */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 32,
  blur = 10,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  blur?: number;
}) {
  return (
    <motion.div
      className={`reveal ${className ?? ""}`}
      initial={{ opacity: 0, y, filter: `blur(${blur}px)` }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={VIEWPORT}
      transition={{ duration: 1, ease: EASE_OUT, delay }}>
      {children}
    </motion.div>
  );
}

export const staggerParent = (stagger = 0.1, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
});

export const riseChild = {
  hidden: { opacity: 0, y: 36, scale: 0.97, filter: "blur(8px)" },
  show: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transition: { duration: 0.9, ease: EASE_OUT } },
};

/** Props for a list whose children (with `variants={riseChild}`) cascade in on scroll. */
export const staggerInView = (stagger = 0.1, delay = 0) => ({
  variants: staggerParent(stagger, delay),
  initial: "hidden" as const,
  whileInView: "show" as const,
  viewport: VIEWPORT,
});

/**
 * A headline whose words rise one after another from behind a mask, tilting upright as they land.
 * `play` starts it (defaults to when it scrolls into view).
 */
export function WordReveal({
  text,
  className,
  delay = 0,
  stagger = 0.07,
  play,
}: {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
  play?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, VIEWPORT);
  const show = play ?? inView;
  const lines = text.split("\n");
  let index = 0;

  return (
    <span ref={ref} className={className} aria-label={text.replace(/\n/g, " ")}>
      {lines.map((line, li) => (
        <span key={li} aria-hidden="true" className="block">
          {line.split(" ").map((word, wi) => {
            const i = index++;
            return (
              <span key={wi} className="reveal-mask inline-block overflow-hidden pb-[0.12em] align-bottom">
                <motion.span
                  className="reveal inline-block origin-bottom-left will-change-transform"
                  initial={{ y: "105%", rotate: 6, opacity: 0 }}
                  animate={show ? { y: "0%", rotate: 0, opacity: 1 } : undefined}
                  transition={{ duration: 1.05, ease: EASE_OUT, delay: delay + i * stagger }}>
                  {word}
                  {wi < line.split(" ").length - 1 ? " " : ""}
                </motion.span>
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

// ---------- Pointer-reactive glass ----------

/**
 * A card that tilts toward the pointer in 3D, with a glare that follows it across the glass.
 * Falls back to a flat card on touch screens and with Reduce Motion.
 */
export function TiltCard({
  children,
  className,
  max = 7,
  glare = true,
}: {
  children: React.ReactNode;
  className?: string;
  max?: number;
  glare?: boolean;
}) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const springX = useSpring(px, { stiffness: 160, damping: 18 });
  const springY = useSpring(py, { stiffness: 160, damping: 18 });
  const rotateX = useTransform(springY, [0, 1], [max, -max]);
  const rotateY = useTransform(springX, [0, 1], [-max, max]);
  const gx = useTransform(springX, (v) => `${v * 100}%`);
  const gy = useTransform(springY, (v) => `${v * 100}%`);
  const glareBg = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, var(--glass-caustic), transparent 55%)`;
  const [hover, setHover] = useState(false);

  return (
    <div style={{ perspective: 1100 }} className="h-full">
      <motion.div
        className={`relative h-full ${className ?? ""}`}
        style={reduce ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const rect = e.currentTarget.getBoundingClientRect();
          px.set((e.clientX - rect.left) / rect.width);
          py.set((e.clientY - rect.top) / rect.height);
        }}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
        onPointerLeave={() => {
          setHover(false);
          px.set(0.5);
          py.set(0.5);
        }}>
        {children}
        {glare && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-soft-light"
            style={{ background: glareBg }}
            animate={{ opacity: hover ? 1 : 0 }}
            transition={{ duration: 0.4 }}
          />
        )}
      </motion.div>
    </div>
  );
}

/** A number that counts up when it scrolls into view. */
export function CountUp({ to, decimals = 0, suffix = "", duration = 1.6 }: { to: number; decimals?: number; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, VIEWPORT);
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, to, { duration, ease: EASE_OUT, onUpdate: setValue });
    return () => controls.stop();
  }, [inView, to, duration]);
  return (
    <span ref={ref} className="tabular-nums">
      {value.toFixed(decimals)}
      {suffix}
    </span>
  );
}
