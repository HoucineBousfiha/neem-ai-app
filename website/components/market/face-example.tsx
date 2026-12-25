"use client";

import { useInView } from "motion/react";
import { useRef } from "react";

import { SplitCompare } from "@/components/landing/face-compare";

import { useMarket } from "./context";

/** The app's Day 0 / Day 90 example. The line sweeps across once when it comes into view. */
export function FaceExample({ className = "" }: { className?: string }) {
  const { web } = useMarket();
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, amount: 0.6 });
  const label = "pointer-events-none absolute bottom-3 rounded-full bg-brand-deep px-3 py-1 text-[13px] font-semibold text-on-brand";
  return (
    <div ref={box} className={`relative overflow-hidden ${className}`}>
      <SplitCompare className="absolute inset-0" demo={seen} />
      <span className={`${label} start-3`}>{web("day", { day: 0 })}</span>
      <span className={`${label} end-3`}>{web("day", { day: 90 })}</span>
    </div>
  );
}
