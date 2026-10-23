"use client";

import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { CheckIcon, SparklesIcon } from "@/components/icons";
import { useLocale } from "@/components/locale";
import { fmt } from "@/lib/i18n";

// Concern chips from the app's describe-skin screen (how.chips), and for each sample description
// (how.scripts) the concerns the AI would pick out of it (indexes into the chips).
const FOUND = [
  [2, 0],
  [1, 3],
];

type Phase = "typing" | "reading" | "found" | "clearing";

const TYPE_MS = 42; // per character
const READ_MS = 1400;
const CHIP_STAGGER_MS = 380;
const HOLD_MS = 2200;
const CLEAR_MS = 450;

/**
 * "Describe your skin": a description types itself into the field, Neem AI reads it (pulsing dots,
 * never a spinner), then the matching concern chips switch on one by one. Loops through two sample
 * descriptions while on screen; with Reduce Motion it shows the first one's result, still.
 */
export function DescribeDemo() {
  const { t } = useLocale();
  const SCRIPTS = t.how.scripts.map((text, i) => ({ text, found: FOUND[i] }));
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  const [script, setScript] = useState(0);
  const [typed, setTyped] = useState(reduce ? SCRIPTS[0].text.length : 0);
  const [phase, setPhase] = useState<Phase>(reduce ? "found" : "typing");
  const [lit, setLit] = useState<number[]>(reduce ? SCRIPTS[0].found : []);

  const { text, found } = SCRIPTS[script];

  useEffect(() => {
    if (reduce || !inView) return;
    let timer: ReturnType<typeof setTimeout>;
    if (phase === "typing") {
      timer = typed < text.length ? setTimeout(() => setTyped((n) => n + 1), TYPE_MS) : setTimeout(() => setPhase("reading"), 350);
    } else if (phase === "reading") {
      timer = setTimeout(() => setPhase("found"), READ_MS);
    } else if (phase === "found") {
      timer =
        lit.length < found.length
          ? setTimeout(() => setLit((l) => [...l, found[l.length]]), lit.length === 0 ? 150 : CHIP_STAGGER_MS)
          : setTimeout(() => setPhase("clearing"), HOLD_MS);
    } else {
      timer = setTimeout(() => {
        setScript((s) => (s + 1) % FOUND.length);
        setTyped(0);
        setLit([]);
        setPhase("typing");
      }, CLEAR_MS);
    }
    return () => clearTimeout(timer);
  }, [reduce, inView, phase, typed, text, lit, found]);

  const clearing = phase === "clearing";

  return (
    <div ref={ref} className="w-full">
      {/* The description field (a solid panel: no glass inside a glass card). */}
      <div className="min-h-[58px] rounded-2xl border border-line bg-surface/75 px-3.5 py-2.5 shadow-[0_8px_20px_-16px_var(--glass-shadow)] dark:bg-surface/60">
        <motion.p
          className="text-[12.5px] leading-[1.45] text-foreground"
          animate={{ opacity: clearing ? 0 : 1 }}
          transition={{ duration: CLEAR_MS / 1000 }}>
          {text.slice(0, typed)}
          {phase === "typing" && !reduce && (
            <motion.span
              aria-hidden="true"
              className="ms-px inline-block h-[14px] w-[1.5px] translate-y-[2px] bg-mark"
              animate={{ opacity: [1, 0, 1] }}
              transition={{ duration: 0.9, repeat: Infinity }}
            />
          )}
        </motion.p>
      </div>

      {/* What the AI is doing. */}
      <div className="mt-2.5 flex h-5 items-center gap-1.5 text-[11.5px] font-medium">
        <AnimatePresence mode="wait" initial={false}>
          {phase === "reading" && (
            <motion.span
              key="reading"
              className="flex items-center gap-1.5 text-foreground-muted"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}>
              <SparklesIcon size={13} className="text-mark" />
              {t.how.reading}
              <span className="flex gap-[3px]" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="size-[4px] rounded-full bg-mark"
                    animate={{ opacity: [0.25, 1, 0.25], scale: [0.8, 1.1, 0.8] }}
                    transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </span>
            </motion.span>
          )}
          {(phase === "found" || clearing) && (
            <motion.span
              key="found"
              className="flex items-center gap-1.5 text-mark"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: clearing ? 0 : 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}>
              <CheckIcon size={13} />
              {fmt(t.how.found, { n: found.length })}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* The concern chips: the ones the AI picked out switch on. */}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {t.how.chips.map((chip, i) => {
          const on = lit.includes(i) && !clearing;
          return (
            <motion.span
              key={chip}
              animate={on ? { scale: [1, 1.12, 1] } : { scale: 1 }}
              transition={{ duration: 0.45 }}
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-medium transition-[background,color,box-shadow] duration-300 ${
                on ? "btn-primary" : "glass-lite text-foreground"
              }`}>
              {on && <CheckIcon size={12} />}
              {chip}
            </motion.span>
          );
        })}
      </div>
    </div>
  );
}
