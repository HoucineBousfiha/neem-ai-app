"use client";

import { motion, useInView, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { useLocale } from "@/components/locale";
import { fmt } from "@/lib/i18n";

// The app's face models (1094×1438 studio portraits on warm cream), alternating women and men.
const FACES = [
  "neem/face-models/women-v1-05.png",
  "neem/face-models/men-v1-06.png",
  "neem/face-models/women-v1-02.png",
  "neem/face-models/men-v1-02.png",
  "neem/face-models/3e058cd6-d6b0-473c-b084-e95489aefeea.png",
  "neem/face-models/d50a1e44-dcf6-480e-8245-12e11ef1042c.png",
  "neem/face-models/women-v1-06.png",
  "neem/face-models/men-v1-05.png",
  "neem/face-models/women-v1-03.png",
  "neem/face-models/skincare_model_man_01.png",
  "neem/face-models/skincare_model_woman_02.png",
  "neem/face-models/men-v1-08.png",
  "neem/face-models/skincare_model_woman_01.png",
  "neem/face-models/men-v1-04.png",
];

// No blur on the neighbours: an animated blur inside the masked row draws stray lines in iOS Safari.
// The selected face: a rounded 4:5 tile, the portraits' own shape, so the whole face fits.
const WIDTH = 74;
const HEIGHT = 92;
const SLOTS = [
  // by distance from the selected face
  { x: 0, scale: 1, opacity: 1, gray: 0 },
  { x: 72, scale: 0.64, opacity: 1, gray: 1 },
  { x: 120, scale: 0.48, opacity: 0.5, gray: 1 },
];
const HIDDEN = { x: 160, scale: 0.4, opacity: 0, gray: 1 };
const INTERVAL_MS = 2400;

/** Signed distance of face `i` from the selected one, wrapped into [-N/2, N/2]. */
const offsetOf = (i: number, selected: number) => {
  const n = FACES.length;
  return ((((i - selected) % n) + n + Math.floor(n / 2)) % n) - Math.floor(n / 2);
};

/**
 * "Choose a face": a horizontal carousel of the face models that rolls on its own. The selected
 * face sits in the middle in full color with the forest ring; its neighbours recede, smaller,
 * and grey, and fade out at the card's edges. Hover pauses it, a click selects a
 * face, and with Reduce Motion it stays still.
 */
export function FaceCarousel() {
  const { t } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  const [selected, setSelected] = useState(4);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!inView || paused || reduce) return;
    const timer = setInterval(() => setSelected((s) => (s + 1) % FACES.length), INTERVAL_MS);
    return () => clearInterval(timer);
  }, [inView, paused, reduce]);

  return (
    <div
      ref={ref}
      role="group"
      aria-label={t.how.faces}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative h-[104px] w-full [mask-image:linear-gradient(to_right,transparent_0%,black_20%,black_80%,transparent_100%)]">
      {FACES.map((src, i) => {
        const d = offsetOf(i, selected);
        const slot = SLOTS[Math.abs(d)] ?? HIDDEN;
        const active = d === 0;
        return (
          <motion.button
            key={src}
            type="button"
            onClick={() => setSelected(i)}
            aria-label={fmt(t.how.face, { i: i + 1, n: FACES.length })}
            aria-pressed={active}
            tabIndex={Math.abs(d) <= 1 ? 0 : -1}
            className="absolute top-1/2 left-1/2 rounded-[22px]"
            style={{ width: WIDTH, height: HEIGHT, marginTop: -HEIGHT / 2, marginLeft: -WIDTH / 2, zIndex: 10 - Math.abs(d) * 2 }}
            initial={false}
            animate={{
              x: Math.sign(d) * slot.x,
              scale: slot.scale,
              opacity: slot.opacity,
              filter: `grayscale(${slot.gray})`,
            }}
            transition={{ type: "spring", stiffness: 110, damping: 20, mass: 0.9 }}>
            <span
              className={`relative block size-full overflow-hidden rounded-[22px] bg-[#EAE3D6] transition-shadow duration-500 ${
                active
                  ? "shadow-[0_10px_24px_-10px_rgba(11,58,36,0.55)] ring-2 ring-mark ring-offset-[3px] ring-offset-[var(--surface)]"
                  : "shadow-[0_6px_14px_-8px_rgba(0,0,0,0.35)] ring-1 ring-white/80"
              }`}>
              {/* Anchored at the top of the portrait: hair to below the chin, nothing cut off. */}
              <Image src={src} alt="" fill sizes="160px" className="object-cover object-top" />
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
