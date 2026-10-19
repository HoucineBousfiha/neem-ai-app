"use client";

import { useEffect, useRef } from "react";
import { preload } from "react-dom";

import { imageKitUrl } from "@/lib/imagekit";

// The hero background in layers (design/neem-hero-leaves): a clean cream plate, three leaf clusters
// and the water (drop + ripple), all 1672×941 with identical framing, so they stack 1:1. Served from
// ImageKit like every image on the site. Motion and tuning follow the package's neem-hero-leaves.js.

const LAYER_PATH = (name: string) => `neem/website/hero-leaves/${name}-v2.png`;
const WIDTHS = [828, 1200, 1600, 2048, 2560];

// Every layer gets the same srcset and sizes, so the browser picks the same width for all of them
// and they stay aligned. object-fit: cover + the same object-position everywhere (package rule).
const srcSet = (name: string) => WIDTHS.map((w) => `${imageKitUrl(LAYER_PATH(name), { width: w })} ${w}w`).join(", ");
const SIZES = "100vw";

/**
 * Stacking order bottom → top (the layers recompose the original image only in this order).
 * out: where the cluster sits when hidden (x/y in % of the hero, r in deg, s = scale).
 */
const LEAF_LAYERS = [
  { name: "leaf-left-top", origin: "0% 0%", out: { x: -38, y: -30, r: -10, s: 1.08 }, delay: 0, scrollDepth: 1.0, sway: { deg: 0.8, dur: 9 } },
  { name: "leaf-left-bottom", origin: "0% 100%", out: { x: -36, y: 30, r: 8, s: 1.08 }, delay: 160, scrollDepth: 1.15, sway: { deg: 0.9, dur: 8 } },
  { name: "leaf-right", origin: "100% 60%", out: { x: 42, y: 6, r: -6, s: 1.1 }, delay: 80, scrollDepth: 1.05, sway: { deg: 0.7, dur: 10 } },
] as const;

const INTRO_DURATION = 1900; // ms per cluster
const INTRO_START_DELAY = 150; // ms before the first cluster moves
const SCROLL_DISTANCE = 0.75; // fraction of the hero's height over which the leaves fully exit
const SMOOTHING = 0.12; // scroll inertia (lower = softer)

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOutQuint = (t: number) => 1 - Math.pow(1 - t, 5);
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function LayerImage({ name, className = "" }: { name: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a plain <img> keeps every layer on the exact same srcset
    <img
      src={imageKitUrl(LAYER_PATH(name), { width: 1600 })}
      srcSet={srcSet(name)}
      sizes={SIZES}
      alt=""
      draggable={false}
      decoding="async"
      className={`absolute inset-0 block size-full object-cover object-center select-none ${className}`}
    />
  );
}

/**
 * The hero's living background. It starts as a clean cream plate; when `play` turns on (the intro
 * curtain lifts) each leaf cluster glides in from its corner and the water drop and ripple fade in
 * with them, then the leaves sway slowly. Scrolling down drifts the leaves back out to their corners
 * and fades the water; scrolling up brings them back (tied to scroll position, so it is reversible).
 * With Reduce Motion the scene simply rests in place.
 */
export function HeroLeaves({ play, heroRef }: { play: boolean; heroRef: React.RefObject<HTMLElement | null> }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const leafRefs = useRef<(HTMLDivElement | null)[]>([]);
  const waterRef = useRef<HTMLDivElement>(null);

  // Start fetching every layer with the HTML, so the intro never waits on empty boxes.
  for (const name of ["base", ...LEAF_LAYERS.map((l) => l.name), "water"]) {
    preload(imageKitUrl(LAYER_PATH(name), { width: 1600 }), { as: "image", imageSrcSet: srcSet(name), imageSizes: SIZES });
  }

  useEffect(() => {
    const container = containerRef.current;
    const hero = heroRef.current;
    const leaves = leafRefs.current;
    const water = waterRef.current;
    if (!container || !hero || !water || leaves.some((l) => !l)) return;

    const apply = (index: number, k: number) => {
      // k: 0 = resting, 1 = fully hidden
      const { out } = LEAF_LAYERS[index];
      const e = easeInOutSine(clamp(k));
      const el = leaves[index]!;
      el.style.transform = `translate3d(${out.x * e}%, ${out.y * e}%, 0) rotate(${out.r * e}deg) scale(${1 + (out.s - 1) * e})`;
      el.style.opacity = String(1 - smoothstep(0.45, 1, k));
    };

    const applyWater = (k: number) => {
      // k: 0 = resting, 1 = hidden. Fades a little ahead of the leaves and sinks slightly.
      const e = easeInOutSine(clamp(k));
      water.style.transform = `translate3d(0, ${2.5 * e}%, 0) scale(${1 - 0.03 * e})`;
      water.style.opacity = String(1 - smoothstep(0.1, 0.65, k));
    };

    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      LEAF_LAYERS.forEach((_, i) => apply(i, 0));
      applyWater(0);
      return;
    }

    // Hidden until the hero plays its entrance.
    LEAF_LAYERS.forEach((_, i) => apply(i, 1));
    applyWater(1);
    if (!play) return;

    let alive = true;
    let raf = 0;
    let start: number | null = null;
    let swaying = false;
    let scrollTarget = 0;
    let scrollSmooth = 0;

    const readScroll = () => {
      const rect = hero.getBoundingClientRect();
      scrollTarget = clamp(-rect.top / Math.max(1, hero.offsetHeight * SCROLL_DISTANCE));
    };
    readScroll();
    scrollSmooth = scrollTarget;

    const tick = (now: number) => {
      if (!alive) return;
      if (start === null) start = now + INTRO_START_DELAY;
      scrollSmooth += (scrollTarget - scrollSmooth) * SMOOTHING;
      if (Math.abs(scrollTarget - scrollSmooth) < 0.0005) scrollSmooth = scrollTarget;

      let introDone = true;
      let kSum = 0;
      LEAF_LAYERS.forEach((layer, i) => {
        const t = clamp((now - start! - layer.delay) / INTRO_DURATION);
        if (t < 1) introDone = false;
        const k = Math.max(1 - easeOutQuint(t), clamp(scrollSmooth * layer.scrollDepth));
        kSum += k;
        apply(i, k);
      });
      // The water appears and leaves with the leaves (their average progress).
      applyWater(kSum / LEAF_LAYERS.length);
      if (introDone && !swaying) {
        swaying = true;
        container.classList.add("is-swaying");
      }
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", readScroll, { passive: true });

    // Pause the loop while the hero is far off screen (once the intro is over).
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!raf && alive) raf = requestAnimationFrame(tick);
        } else if (start !== null && performance.now() > start + 3000) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "200px" },
    );

    // Wait for the layers to decode so the clusters never glide in as empty boxes.
    const images = Array.from(container.querySelectorAll("img"));
    void Promise.all(images.map((img) => img.decode().catch(() => {}))).then(() => {
      if (!alive) return;
      raf = requestAnimationFrame(tick);
      io.observe(hero);
    });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", readScroll);
      container.classList.remove("is-swaying");
    };
  }, [play, heroRef]);

  return (
    <div ref={containerRef} aria-hidden="true" className="hero-leaves pointer-events-none absolute inset-0 overflow-hidden">
      {/* Clean cream plate: no leaves, no water. */}
      <LayerImage name="base" />
      {LEAF_LAYERS.map((layer, i) => (
        <div
          key={layer.name}
          ref={(el) => {
            leafRefs.current[i] = el;
          }}
          className="hero-leaf absolute inset-0"
          // Hidden in the server HTML too, so the static leaves never flash before the intro.
          style={{ transformOrigin: layer.origin, opacity: 0 }}>
          <div
            className="hero-leaf__sway absolute inset-0"
            style={{ transformOrigin: layer.origin, "--sway-deg": `${layer.sway.deg}deg`, "--sway-dur": `${layer.sway.dur}s` } as React.CSSProperties}>
            {/* 4% overscan from the center: the sway rotates each cluster around its corner, which
                would otherwise pull the layer off the hero's edge and show a sliver of plate. Safe now
                that the plate has no leaves to line up with; the water keeps the shared framing. */}
            <LayerImage name={layer.name} className="scale-[1.04]" />
          </div>
        </div>
      ))}
      {/* The drop and its ripple, above the leaves; they fade in and out with them. */}
      <div ref={waterRef} className="hero-water absolute inset-0" style={{ transformOrigin: "65% 85%", opacity: 0 }}>
        <LayerImage name="water" />
      </div>
    </div>
  );
}
