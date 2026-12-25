"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { IMAGEKIT_ENDPOINT } from "@/lib/imagekit";

import { markIntroDone } from "./motion";

// The app's launch splash (src/components/splash/animated-splash.tsx): the same Neem splash video,
// light (cream) or dark (forest), streamed from ImageKit. Frame 0 is the plain background. The
// overlay uses the video's background as browsers render it (#F3F0E7 / #225439, a touch off the
// app's #F1EDE2 / #1F4A33 because video is color-managed differently), and on wide screens the
// video's sides are feathered into it, so no browser shows a seam.
const VIDEO = (scheme: "light" | "dark") => `${IMAGEKIT_ENDPOINT}/neem/splash/neem-splash-${scheme}-v4.mp4?tr=orig-true`;
// Same budgets as the app: wait at most this long for the first frame, then skip the video.
const FIRST_FRAME_BUDGET_MS = 1200;
// Ceiling on playback (the video is 2.75 s), in case it stalls on a slow network.
const PLAYBACK_LIMIT_MS = 4000;
const FADE_S = 0.45;

/**
 * First visit of the session: plays the app's splash video once, then fades into the page and the
 * hero starts its entrance. Hidden before paint for returning visits and with Reduce Motion
 * (introScript). Never holds the page: a slow or failing video is skipped.
 */
export function Intro() {
  const [visible, setVisible] = useState(true);
  const [scheme, setScheme] = useState<"light" | "dark" | null>(null);
  const started = useRef(false);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const root = document.documentElement;
    // Returning visit: already hidden by CSS before the first paint.
    if (root.dataset.intro === "skip") return;
    try {
      sessionStorage.setItem("neem-intro", "1");
    } catch {
      // Private mode: the intro may play again next time.
    }
    root.style.overflow = "hidden";
    // Fixed at launch, so the video never swaps halfway through.
    const frame = requestAnimationFrame(() => setScheme(root.classList.contains("dark") ? "dark" : "light"));

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setVisible(false);
      // The hero starts its entrance as the splash fades.
      markIntroDone();
    };
    finishRef.current = finish;
    const budget = setTimeout(() => !started.current && finish(), FIRST_FRAME_BUDGET_MS);
    const limit = setTimeout(finish, PLAYBACK_LIMIT_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(budget);
      clearTimeout(limit);
      root.style.overflow = "";
    };
  }, []);

  return (
    <AnimatePresence
      onExitComplete={() => {
        document.documentElement.style.overflow = "";
      }}>
      {visible && (
        <motion.div
          id="intro"
          key="intro"
          aria-hidden="true"
          className="fixed inset-0 z-[100] bg-[#F3F0E7] dark:bg-[#225439]"
          exit={{ opacity: 0 }}
          transition={{ duration: FADE_S, ease: "easeOut" }}>
          {scheme && (
            <video
              src={VIDEO(scheme)}
              autoPlay
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              // Portrait screens fill like the app. Landscape: full height, and the plain background
              // continues on both sides, so the logo keeps its size.
              className="size-full object-contain [@media(orientation:landscape)]:[mask-image:linear-gradient(to_right,transparent_calc(50%-28vh),black_calc(50%-18vh),black_calc(50%+18vh),transparent_calc(50%+28vh))] [@media(orientation:portrait)]:object-cover"
              onPlaying={() => {
                started.current = true;
              }}
              onEnded={() => finishRef.current()}
              onError={() => finishRef.current()}
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
