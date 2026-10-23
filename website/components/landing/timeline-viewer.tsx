"use client";

import { AnimatePresence, motion, type MotionValue, motionValue, useMotionValueEvent } from "motion/react";
import Image from "next/image";
import { useRef, useState } from "react";

import { useLocale } from "@/components/locale";
import { fmt } from "@/lib/i18n";
import { imageKitUrl, images } from "@/lib/imagekit";

// The app's welcome faces (1024×1229), Day 0 and Day 90 aligned pixel for pixel. Days in between
// are a crossfade of the two, like the app's viewer between neighbouring frames. An illustration,
// not a user's result. Each stage's note: showcase.stops in lib/i18n/dict.
const STOPS = [0, 30, 60, 90];

// Same crop everywhere (viewer, loupe, thumbnails) so the faces line up.
const CROP = "object-cover object-[50%_32%]";
const ZOOM = 2.5;
const LOUPE = 150; // px
const NO_SCROLL = motionValue(0);

/**
 * The showcase's timeline card. A portrait viewer of the face at the current day, and beside it the
 * 90-day timeline: a day counter and the four stages, each with a preview, joined by a rail that
 * fills as time passes. Scrolling plays the timeline until the user picks a stage. Hovering the face
 * with a mouse shows a glass loupe that magnifies the skin.
 */
export function TimelineViewer({ scrollProgress }: { scrollProgress?: MotionValue<number> }) {
  const { t } = useLocale();
  const [day, setDay] = useState(0);
  const [manual, setManual] = useState(false);
  const current = Math.round(day / 30);

  useMotionValueEvent(scrollProgress ?? NO_SCROLL, "change", (p) => {
    if (manual || !scrollProgress) return;
    setDay(Math.min(90, Math.max(0, p * 90)));
  });

  const choose = (d: number) => {
    setManual(true);
    setDay(d);
  };

  return (
    <div className="grid gap-4 sm:grid-cols-[1.12fr_1fr] sm:gap-5">
      <FaceViewer day={day} smooth={manual} />

      <div className="flex flex-col px-1 py-1 sm:py-2">
        {/* Day counter */}
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#B9CC9F] uppercase">{t.showcase.timeline}</p>
            <p className="mt-1 font-display text-[40px] leading-none font-semibold text-[#F5F2E7] tabular-nums">
              {fmt(t.day, { n: Math.round(day) })}
              <span className="ms-1.5 font-sans text-[13px] font-medium text-[#F5F2E7]/55">{t.showcase.of90}</span>
            </p>
          </div>
          <span className="mb-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#F5F2E7]/85 tabular-nums">
            {Math.round((day / 90) * 100)}%
          </span>
        </div>

        {/* The four stages on a rail that fills with time. */}
        <ol className="relative mt-6 flex-1 space-y-2.5" aria-label={t.showcase.days}>
          <span aria-hidden="true" className="absolute top-7 bottom-7 start-[25px] w-[2px] rounded-full bg-white/12">
            <span className="block w-full rounded-full bg-gradient-to-b from-[#B9CC9F] to-[#7FB08D]" style={{ height: `${(day / 90) * 100}%` }} />
          </span>
          {STOPS.map((stop, i) => {
            const active = i === current;
            const reached = day >= stop - 0.5;
            return (
              <li key={stop}>
                <button
                  type="button"
                  onClick={() => choose(stop)}
                  aria-pressed={active}
                  className={`relative flex w-full items-center gap-3.5 rounded-2xl p-1.5 pe-3 text-start transition-colors duration-300 ${
                    active ? "bg-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]" : "hover:bg-white/6"
                  }`}>
                  <span
                    className={`relative block h-[52px] w-[40px] shrink-0 overflow-hidden rounded-[12px] bg-[#EAE3D6] transition-all duration-300 ${
                      active ? "ring-2 ring-[#B9CC9F] ring-offset-2 ring-offset-[#14321F]" : reached ? "ring-1 ring-white/40" : "opacity-60 ring-1 ring-white/20"
                    }`}>
                    <Image src={images.faceDay0} alt="" fill sizes="80px" className={CROP} />
                    <Image src={images.faceDay90} alt="" fill sizes="80px" className={CROP} style={{ opacity: stop / 90 }} />
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[13.5px] font-semibold ${active ? "text-[#F5F2E7]" : "text-[#F5F2E7]/75"}`}>
                      {fmt(t.day, { n: stop })}
                    </span>
                    <span className={`block truncate text-[12px] ${active ? "text-[#F5F2E7]/75" : "text-[#F5F2E7]/45"}`}>{t.showcase.stops[i]}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** The face at `day`, with the glass loupe on hover. */
function FaceViewer({ day, smooth }: { day: number; smooth: boolean }) {
  const { t } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [lens, setLens] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const fade = { opacity: day / 90, transition: smooth ? "opacity 600ms ease" : undefined };
  const stop = STOPS[Math.round(day / 30)];

  const track = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    setLens({ x: e.clientX - rect.left, y: e.clientY - rect.top, w: rect.width, h: rect.height });
  };

  return (
    <div
      ref={ref}
      onPointerMove={track}
      onPointerEnter={track}
      onPointerLeave={() => setLens(null)}
      className={`relative aspect-[4/5] overflow-hidden rounded-[22px] bg-[#EAE3D6] ${lens ? "cursor-none" : ""}`}>
      <Image src={images.faceDay0} alt="" fill sizes="(min-width: 1024px) 340px, 90vw" className={CROP} />
      <Image
        src={images.faceDay90}
        alt={fmt(t.showcase.alt, { n: Math.round(day) })}
        fill
        sizes="(min-width: 1024px) 340px, 90vw"
        className={CROP}
        style={fade}
      />

      {/* Current stage, in glass over the photo. */}
      <div className="pointer-events-none absolute top-3 start-3 rounded-full border border-white/60 bg-white/45 px-3 py-1 text-[12px] font-semibold text-[#0B3A24] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-md">
        {fmt(t.day, { n: stop })}
      </div>
      <div className="pointer-events-none absolute end-3 bottom-3 hidden rounded-full [@media(hover:hover)_and_(pointer:fine)]:block border border-white/50 bg-white/35 px-2.5 py-1 text-[10.5px] font-medium text-[#0B3A24]/80 backdrop-blur-md">
        {t.showcase.hover}
      </div>

      <AnimatePresence>
        {lens && (
          <motion.div
            key="lens"
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 z-10 overflow-hidden rounded-full"
            style={{ width: LOUPE, height: LOUPE, x: lens.x - LOUPE / 2, y: lens.y - LOUPE / 2 }}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}>
            {/* The face again, ZOOM× larger, positioned so the point under the cursor sits in the middle. */}
            <div
              className="absolute top-0 left-0"
              style={{
                width: lens.w * ZOOM,
                height: lens.h * ZOOM,
                transform: `translate(${LOUPE / 2 - lens.x * ZOOM}px, ${LOUPE / 2 - lens.y * ZOOM}px)`,
              }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- full-resolution source for the magnified view */}
              <img src={imageKitUrl(images.faceDay0, { width: 1600 })} alt="" className={`absolute inset-0 size-full ${CROP}`} />
              {/* eslint-disable-next-line @next/next/no-img-element -- full-resolution source for the magnified view */}
              <img src={imageKitUrl(images.faceDay90, { width: 1600 })} alt="" className={`absolute inset-0 size-full ${CROP}`} style={fade} />
            </div>
            {/* Glass: bright rim, top sheen, soft shadow. */}
            <div className="absolute inset-0 rounded-full border-[3px] border-white/70 shadow-[inset_0_2px_8px_rgba(255,255,255,0.6),inset_0_-10px_24px_rgba(0,0,0,0.12),0_18px_40px_-12px_rgba(0,0,0,0.45)]" />
            <div className="absolute inset-x-6 top-2 h-1/3 rounded-full bg-gradient-to-b from-white/45 to-transparent" />
            <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/60 bg-white/50 px-2 py-0.5 text-[10px] font-semibold text-[#0B3A24] backdrop-blur-md">
              {ZOOM}×
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
