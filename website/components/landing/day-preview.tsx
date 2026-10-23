"use client";

import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { useLocale } from "@/components/locale";
import { fmt } from "@/lib/i18n";
import { images } from "@/lib/imagekit";

const STOPS = [0, 30, 60, 90];
// One loop: rest at each stop, travel to the next, then wind back to Day 0.
const KEYS = [0, 0, 30, 30, 60, 60, 90, 90, 0];
const TIMES = [0, 0.08, 0.2, 0.3, 0.42, 0.52, 0.64, 0.86, 1];
const LOOP_S = 7;
const CROP = "object-cover object-[50%_28%]";

/**
 * "See Day 0 – 90": a small timeline that plays on its own. The face (the app's aligned Day 0 and
 * Day 90 faces, crossfaded between) changes as the thumb travels the track, resting at each stop.
 * Plays only while on screen; with Reduce Motion it shows Day 90, still. The track runs from the start
 * edge, so right to left in Arabic.
 */
export function DayPreview() {
  const { t } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  const day = useMotionValue(reduce ? 90 : 0);
  // The live day count, and the last stop the thumb has reached.
  const [shown, setShown] = useState(reduce ? 90 : 0);
  const stop = Math.floor((shown + 0.5) / 30);

  const fade = useTransform(day, [0, 90], [0, 1]);
  const thumb = useTransform(day, [0, 90], ["0%", "100%"]);
  const fill = useTransform(day, [0, 90], [0, 1]);
  useMotionValueEvent(day, "change", (d) => setShown(Math.round(d)));

  useEffect(() => {
    if (reduce) {
      day.set(90);
      return;
    }
    if (!inView) return;
    const controls = animate(day, KEYS, { duration: LOOP_S, times: TIMES, ease: "easeInOut", repeat: Infinity });
    return () => controls.stop();
  }, [inView, reduce, day]);

  return (
    <div ref={ref} className="w-full">
      <div className="relative mx-auto h-[100px] w-[80px] overflow-hidden rounded-[22px] bg-[#EAE3D6] shadow-[0_12px_26px_-12px_rgba(11,58,36,0.5)] ring-2 ring-mark ring-offset-[3px] ring-offset-[var(--surface)]">
        <Image src={images.faceDay0} alt="" fill sizes="160px" className={CROP} />
        <motion.div className="absolute inset-0" style={{ opacity: fade }}>
          <Image src={images.faceDay90} alt="" fill sizes="160px" className={CROP} />
        </motion.div>
        <span className="absolute inset-x-0 bottom-1.5 mx-auto w-max rounded-full border border-white/70 bg-white/60 px-2 py-0.5 text-[10px] font-semibold text-[#0B3A24] tabular-nums backdrop-blur-md">
          {fmt(t.day, { n: shown })}
        </span>
      </div>

      {/* Track with the four stops; the thumb rides with the face. */}
      <div className="mx-auto mt-5 w-[88%]">
        <div className="relative h-4">
          <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-mark/15" />
          <motion.div
            className="absolute inset-x-0 top-1/2 h-[3px] origin-left -translate-y-1/2 rounded-full bg-mark rtl:origin-right"
            style={{ scaleX: fill }}
          />
          {STOPS.map((d, i) => (
            <span
              key={d}
              className={`absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-300 rtl:translate-x-1/2 ${
                i <= stop ? "bg-mark" : "bg-mark/30"
              }`}
              style={{ insetInlineStart: `${(d / 90) * 100}%` }}
            />
          ))}
          <motion.span
            className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mark shadow-[0_2px_8px_rgba(11,58,36,0.4)] ring-[3px] ring-[var(--surface)] rtl:translate-x-1/2"
            style={{ insetInlineStart: thumb }}
          />
        </div>
        <div className="relative mt-1.5 h-4">
          {STOPS.map((d, i) => (
            <span
              key={d}
              className={`absolute -translate-x-1/2 text-[10.5px] font-semibold tabular-nums transition-colors duration-300 rtl:translate-x-1/2 ${
                i === stop ? "text-mark" : "text-foreground-subtle"
              }`}
              style={{ insetInlineStart: `${(d / 90) * 100}%` }}>
              {d}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
