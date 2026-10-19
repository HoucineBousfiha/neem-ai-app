"use client";

import { animate, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { images } from "@/lib/imagekit";

// The app's welcome faces (1024×1229), Day 0 and Day 90 aligned pixel for pixel. An illustration
// of the simulation, not a user's result.
const FACE_SIZES = "(min-width: 1024px) 360px, 80vw";

/**
 * Before/after split: drag the line (or use the arrow keys) to compare Day 0 with Day 90.
 * `className` sets its position and size (e.g. "absolute inset-0"). With `demo`, the line sweeps
 * across once to show it can be dragged (skipped once the user touches it, and with Reduce Motion).
 */
export function SplitCompare({ className = "relative", demo = false }: { className?: string; demo?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [split, setSplit] = useState(50);
  const dragging = useRef(false);
  const touched = useRef(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!demo || reduce) return;
    const controls = animate(50, [50, 22, 78, 50], {
      duration: 2.8,
      delay: 1.7,
      ease: [0.65, 0, 0.35, 1],
      times: [0, 0.35, 0.75, 1],
      onUpdate: (v) => !touched.current && setSplit(v),
    });
    return () => controls.stop();
  }, [demo, reduce]);

  const moveTo = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    touched.current = true;
    setSplit(Math.min(96, Math.max(4, ((clientX - rect.left) / rect.width) * 100)));
  };

  return (
    <div
      ref={ref}
      className={`cursor-ew-resize touch-pan-y overflow-hidden select-none ${className}`}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        moveTo(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}>
      <Image src={images.faceDay90} alt="Simulated skin on day 90" fill sizes={FACE_SIZES} className="object-cover" preload />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
        <Image src={images.faceDay0} alt="Simulated skin on day 0" fill sizes={FACE_SIZES} className="object-cover" preload />
      </div>
      {/* The split line and its glass handle. */}
      <div className="absolute inset-y-0 w-px bg-white/80 shadow-[0_0_12px_rgba(0,0,0,0.25)]" style={{ left: `${split}%` }}>
        <div className="absolute top-1/2 left-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_18px_rgba(0,0,0,0.18)] backdrop-blur-md">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="m9 6-6 6 6 6M15 6l6 6-6 6" />
          </svg>
        </div>
      </div>
      <input
        type="range"
        min={4}
        max={96}
        value={Math.round(split)}
        onChange={(e) => {
          touched.current = true;
          setSplit(Number(e.target.value));
        }}
        aria-label="Compare day 0 and day 90"
        // Keyboard and screen readers only: pointer drags are handled by the container.
        className="pointer-events-none absolute inset-0 opacity-0"
      />
    </div>
  );
}
