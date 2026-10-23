"use client";

import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { BellIcon, CalendarIcon, CheckIcon, MoonIcon, SparklesIcon, SunIcon } from "@/components/icons";
import { Reveal, riseChild, staggerInView, WordReveal } from "@/components/motion";

import { CleanserArt, PumpArt, TubeArt } from "./product-art";

// The app's My Schedule (Home): today's routine steps, morning and evening, checked off one by one,
// with reminders that can be snoozed. Sample products; wording follows the app.

const POINTS = [
  {
    Icon: SparklesIcon,
    title: "Built from the label",
    body: "Neem AI reads the product’s directions and suggests when and how often to use it.",
  },
  {
    Icon: CalendarIcon,
    title: "Your times, your days",
    body: "Morning, evening or both, every day or the days you choose. Pause anytime.",
  },
  { Icon: BellIcon, title: "Gentle reminders", body: "A notification at the time you pick. Snooze it for 15 minutes or an hour." },
  { Icon: CheckIcon, title: "Check it off", body: "Tick each step and watch your day and week fill in." },
];

type Slot = "morning" | "evening";
// Each step shows a generic product drawing for its type (no brands), as the widgets do.
const TASKS: { id: string; product: string; kind: string; slot: Slot; Art: typeof CleanserArt }[] = [
  { id: "cleanser-am", product: "Gentle Cleanser", kind: "Cleanser", slot: "morning", Art: CleanserArt },
  { id: "spf-am", product: "SPF 50 Sunscreen", kind: "Sunscreen", slot: "morning", Art: TubeArt },
  { id: "cleanser-pm", product: "Gentle Cleanser", kind: "Cleanser", slot: "evening", Art: CleanserArt },
  { id: "serum-pm", product: "Niacinamide Serum", kind: "Serum", slot: "evening", Art: PumpArt },
];
// The demo ticks these, then the reminder arrives for the last step.
const AUTO = ["cleanser-am", "spf-am", "cleanser-pm"];
const REMINDER_TASK = "serum-pm";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const TODAY = 3; // an illustrative Thursday

export function Routine() {
  return (
    <section id="routine" className="relative scroll-mt-6 py-20 sm:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_45%_50%_at_75%_50%,var(--highlight)_0%,transparent_70%)] opacity-50"
      />
      <div className="relative mx-auto grid max-w-[1180px] items-center gap-12 px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-tagline">My Schedule</p>
          <h2 className="mt-3 font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.015em] text-heading sm:text-[44px]">
            <WordReveal text={"From scan\nto daily routine."} />
          </h2>
          <Reveal delay={0.3} y={16}>
            <p className="mt-4 max-w-[440px] text-[15.5px] leading-relaxed text-foreground-muted">
              Liked what you saw? Neem turns the product into a simple routine, reminds you when it’s time, and keeps track of every step.
            </p>
          </Reveal>

          <motion.ul className="mt-9 grid gap-5 sm:grid-cols-2" {...staggerInView(0.1, 0.2)}>
            {POINTS.map(({ Icon, title, body }) => (
              <motion.li key={title} variants={riseChild} className="reveal flex gap-3.5">
                <span className="glass-lite flex size-10 shrink-0 items-center justify-center rounded-full text-mark">
                  <Icon size={18} />
                </span>
                <div>
                  <h3 className="text-[14.5px] font-semibold text-heading">{title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-foreground-muted">{body}</p>
                </div>
              </motion.li>
            ))}
          </motion.ul>
          <p className="mt-7 text-[11.5px] text-foreground-subtle">
            Routines are guidance, not medical advice. Always check the product label.
          </p>
        </div>

        <Reveal delay={0.15}>
          <TodayCard />
        </Reveal>
      </div>
    </section>
  );
}

/** The interactive Today card: week strip, progress ring, tasks, and a reminder that slides in. */
function TodayCard() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -20% 0px" });
  const reduce = useReducedMotion();
  const [done, setDone] = useState<string[]>(reduce ? AUTO : []);
  const [reminder, setReminder] = useState(false);
  const touched = useRef(false);
  const snoozeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(snoozeTimer.current), []);

  // The demo: tick the first steps one by one, then the evening reminder arrives.
  useEffect(() => {
    if (!inView || reduce) return;
    const timers = AUTO.map((id, i) =>
      setTimeout(() => !touched.current && setDone((d) => (d.includes(id) ? d : [...d, id])), 900 + i * 850),
    );
    timers.push(setTimeout(() => setReminder(true), 900 + AUTO.length * 850 + 600));
    return () => timers.forEach(clearTimeout);
  }, [inView, reduce]);

  const toggle = (id: string) => {
    touched.current = true;
    setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
    if (id === REMINDER_TASK) setReminder(false);
  };

  const snooze = () => {
    setReminder(false);
    // Comes back a little later, like a snoozed reminder (hidden anyway once the step is done).
    clearTimeout(snoozeTimer.current);
    snoozeTimer.current = setTimeout(() => setReminder(true), 6000);
  };

  const total = TASKS.length;
  const count = done.length;
  const next = TASKS.find((t) => !done.includes(t.id));
  const status = next ? `Next up: ${next.product} · ${next.slot === "morning" ? "Morning" : "Evening"}` : "All done. Your skin thanks you.";

  return (
    <div ref={ref} className="relative pt-24 sm:pt-12">
      <div className="glass glass-sheen rounded-[30px] p-5 sm:p-6">
        {/* Header: title, status and the day's progress ring. */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground-subtle">Thursday</p>
            <h3 className="mt-1 font-display text-[24px] font-semibold text-heading">Today’s tasks</h3>
            <motion.p
              key={status}
              className="mt-1 text-[12.5px] text-foreground-muted"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}>
              {status}
            </motion.p>
          </div>
          <ProgressRing done={count} total={total} />
        </div>

        {/* Week strip. */}
        <ol className="mt-5 grid grid-cols-7 gap-1.5" aria-label="This week">
          {WEEK.map((d, i) => {
            const isToday = i === TODAY;
            const past = i < TODAY;
            return (
              <li
                key={i}
                className={`flex flex-col items-center gap-1.5 rounded-2xl py-2 text-[11px] font-semibold ${
                  isToday ? "btn-primary" : "border-line border bg-surface/60 text-foreground-muted dark:bg-surface/40"
                }`}>
                {d}
                <span
                  className={`size-1.5 rounded-full ${
                    isToday ? (count === total ? "bg-on-brand" : "bg-on-brand/40") : past ? "bg-mark" : "bg-mark/20"
                  }`}
                />
              </li>
            );
          })}
        </ol>

        {/* Tasks, by time of day. */}
        {(["morning", "evening"] as Slot[]).map((slot) => (
          <div key={slot} className="mt-5">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground-muted">
              {slot === "morning" ? <SunIcon size={14} className="text-mark" /> : <MoonIcon size={14} className="text-mark" />}
              {slot === "morning" ? "Morning" : "Evening"}
            </p>
            <ul className="mt-2 space-y-2">
              {TASKS.filter((t) => t.slot === slot).map((t) => (
                <TaskRow key={t.id} task={t} checked={done.includes(t.id)} onToggle={() => toggle(t.id)} />
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* The reminder, sliding in like a notification over the card. */}
      <AnimatePresence>
        {reminder && !done.includes(REMINDER_TASK) && (
          <motion.div
            role="status"
            className="liquid-glass absolute left-1 right-1 top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[20px] p-2.5 sm:left-16 sm:right-2 sm:flex-nowrap"
            initial={{ opacity: 0, y: -18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}>
            <span className="btn-primary flex size-9 shrink-0 items-center justify-center rounded-xl">
              <BellIcon size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold text-heading">Time for your evening routine</p>
              <p className="truncate text-[11.5px] text-foreground-muted">Niacinamide Serum · now</p>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <button
                type="button"
                onClick={snooze}
                className="glass-lite flex-1 shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold text-heading transition-transform active:scale-[0.97]">
                Snooze 15 min
              </button>
              <button
                type="button"
                onClick={() => toggle(REMINDER_TASK)}
                aria-label="Mark Niacinamide Serum as done"
                className="btn-primary flex flex-1 shrink-0 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-transform active:scale-[0.97]">
                <CheckIcon size={12} /> Done
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TaskRow({ task, checked, onToggle }: { task: (typeof TASKS)[number]; checked: boolean; onToggle: () => void }) {
  const slot = task.slot === "morning" ? "morning" : "evening";
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={checked}
        aria-label={`${checked ? "Mark as not done" : "Mark as done"}: ${task.product}, ${slot}`}
        className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-start transition-colors duration-300 ${
          checked ? "border-mark/25 bg-highlight/70" : "border-line bg-surface/70 hover:bg-surface dark:bg-surface/50"
        }`}>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted">
          <task.Art width={26} height={34} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate text-[13.5px] font-semibold ${checked ? "text-foreground-muted line-through decoration-mark/40" : "text-heading"}`}>
            {task.product}
          </span>
          <span className="block text-[11.5px] text-foreground-subtle">{task.kind}</span>
        </span>
        {/* The check fills like the app's water fill. */}
        <span className="relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-mark/40">
          <motion.span
            className="absolute inset-x-0 bottom-0 bg-mark"
            initial={false}
            animate={{ height: checked ? "100%" : "0%" }}
            transition={{ type: "spring", stiffness: 140, damping: 18 }}
          />
          <AnimatePresence>
            {checked && (
              <motion.span
                className="relative text-on-brand"
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                exit={{ scale: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 18, delay: 0.1 }}>
                <CheckIcon size={14} strokeWidth={2.4} />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      </button>
    </li>
  );
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-[68px] shrink-0" role="img" aria-label={`${done} of ${total} routine steps done today`}>
      <svg viewBox="0 0 64 64" className="size-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeWidth="6" className="text-mark/12" />
        <motion.circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          className="text-mark"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: c * (1 - done / total) }}
          transition={{ type: "spring", stiffness: 80, damping: 18 }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[17px] font-semibold tabular-nums text-heading">
        {done}/{total}
      </span>
    </div>
  );
}
