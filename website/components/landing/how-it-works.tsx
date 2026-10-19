"use client";

import { motion, type MotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useRef } from "react";

import { CameraIcon, ChatIcon, SparklesIcon, UserIcon } from "@/components/icons";
import { riseChild, staggerInView, TiltCard } from "@/components/motion";

import { DayPreview } from "./day-preview";
import { DescribeDemo } from "./describe-demo";
import { FaceCarousel } from "./face-carousel";
import { ScanIllustration } from "./scan-illustration";
import { SectionHeading } from "./parts";

const STEPS = [
  {
    n: "01",
    Icon: UserIcon,
    title: "Choose a face",
    body: "Pick a realistic AI face model. No selfie needed.",
    visual: <FacesVisual />,
  },
  {
    n: "02",
    Icon: ChatIcon,
    title: "Describe your skin",
    body: "Type your concerns in your own words, or choose from our chips.",
    visual: <ChipsVisual />,
  },
  {
    n: "03",
    Icon: CameraIcon,
    title: "Scan a product",
    body: "Take a photo of the front, or of the ingredients label.",
    visual: <ScanVisual />,
  },
  {
    n: "04",
    Icon: SparklesIcon,
    title: "See Day 0 – 90",
    body: "Get a personalized simulation of your skin journey.",
    visual: <TimelineVisual />,
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="relative scroll-mt-6 py-20 sm:py-24">
      {/* A soft forest glow behind the heading, faded in from nothing so the section has no visible top edge. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_22%,var(--highlight)_0%,transparent_70%)] opacity-60 [mask-image:linear-gradient(to_bottom,transparent_0%,black_35%)]"
      />
      <div className="relative mx-auto max-w-[1180px] px-6">
        <SectionHeading title="How it works" subtitle="From your skin concerns to realistic results, in just a few steps." />

        <motion.ol className="relative mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4" {...staggerInView(0.14)}>
          {STEPS.map((step) => (
            <motion.li key={step.n} variants={riseChild} className="reveal">
              <TiltCard className="glass glass-sheen flex flex-col rounded-[26px] p-6">
                <div className="flex items-center justify-between" style={{ transform: "translateZ(30px)" }}>
                  <span className="glass-lite rounded-full px-2.5 py-1 text-[11px] font-semibold text-mark">{step.n}</span>
                  <step.Icon size={18} className="text-mark/70" />
                </div>
                <h3 className="mt-5 font-display text-[21px] font-semibold text-heading" style={{ transform: "translateZ(24px)" }}>
                  {step.title}
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-foreground-muted">{step.body}</p>
                <div className="mt-6 flex min-h-[110px] flex-1 items-end" style={{ transform: "translateZ(40px)" }}>
                  {step.visual}
                </div>
              </TiltCard>
            </motion.li>
          ))}
        </motion.ol>

        <StepTrack />
      </div>
    </section>
  );
}

// Card centers in the 4-column grid (gap-5 = 20px between columns).
const stepCenter = (i: number) => `calc(${(i + 0.5) * 25}% + ${20 * (i / 4 - 0.375)}px)`;

/**
 * The app's step indicator under the cards (desktop): a hairline track that fills smoothly as the
 * section scrolls up, lighting each step's dot as the fill reaches it.
 */
function StepTrack() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.95", "start 0.5"] });
  const fill = useSpring(scrollYProgress, { stiffness: 60, damping: 22, mass: 0.6 });

  return (
    <div ref={ref} aria-hidden="true" className="relative mt-9 hidden h-4 lg:block">
      <div
        className="absolute top-1/2 h-[2px] -translate-y-1/2 overflow-hidden rounded-full bg-mark/10"
        style={{ left: stepCenter(0), right: `calc(100% - ${stepCenter(3)})` }}>
        <motion.div
          className="h-full origin-left rounded-full bg-gradient-to-r from-accent via-mark to-mark"
          style={{ scaleX: fill }}
        />
      </div>
      {STEPS.map((step, i) => (
        <StepDot key={step.n} index={i} fill={fill} />
      ))}
    </div>
  );
}

function StepDot({ index, fill }: { index: number; fill: MotionValue<number> }) {
  const at = index / (STEPS.length - 1);
  const on = useTransform(fill, [Math.max(0, at - 0.04), at + 0.0001], [0, 1]);
  const scale = useTransform(on, [0, 1], [0.55, 1]);
  return (
    <span
      className="absolute top-1/2 flex size-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-canvas ring-1 ring-mark/20"
      style={{ left: stepCenter(index) }}>
      <motion.span className="size-2.5 rounded-full bg-mark shadow-[0_0_10px_var(--mark)]" style={{ opacity: on, scale }} />
    </span>
  );
}

function FacesVisual() {
  return <FaceCarousel />;
}

function ChipsVisual() {
  return <DescribeDemo />;
}

function ScanVisual() {
  return <ScanIllustration />;
}


function TimelineVisual() {
  return <DayPreview />;
}
