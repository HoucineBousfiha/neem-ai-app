/**
 * Neem hero — animated leaves (framework-free, no dependencies).
 *
 * Behaviour
 *  - On load: each leaf cluster slides in from its corner (hidden -> resting), staggered.
 *  - While resting: a very slow, subtle sway so the scene feels alive.
 *  - Scroll down: leaves drift back out to their corners and fade.
 *  - Scroll up: they come back. Fully reversible because it is tied to scroll position.
 *  - prefers-reduced-motion: leaves are shown at rest, no motion.
 *
 * Usage
 *   import { mountHeroLeaves } from './neem-hero-leaves.js';
 *   const destroy = mountHeroLeaves(document.querySelector('.hero-leaves'), {
 *     hero: document.querySelector('#hero'),          // element whose height drives the scroll exit
 *     assetBase: '/assets/hero',                       // folder holding the .webp layers
 *   });
 *
 * Layer files expected in assetBase: base.webp (used by CSS as the hero background),
 *   leaf-left-top.webp, leaf-left-bottom.webp, leaf-right.webp, water.webp
 *   (all 1672x941, same framing, so they stack 1:1).
 */

export const LEAF_LAYERS = [
  // Order = stacking order (bottom -> top). It must stay this way: the layers were cut to
  // recompose the original image exactly when stacked like this.
  // out = where the layer sits when fully hidden (x/y in % of the hero, r in deg, s = scale)
  { name: 'leaf-left-top',    origin: '0% 0%',    out: { x: -38, y: -30, r: -10, s: 1.08 }, delay: 0,   scrollDepth: 1.0,  sway: { deg: 0.8, dur: 9 } },
  { name: 'leaf-left-bottom', origin: '0% 100%',  out: { x: -36, y:  30, r:   8, s: 1.08 }, delay: 160, scrollDepth: 1.15, sway: { deg: 0.9, dur: 8 } },
  { name: 'leaf-right',       origin: '100% 60%', out: { x:  42, y:   6, r:  -6, s: 1.10 }, delay: 80,  scrollDepth: 1.05, sway: { deg: 0.7, dur: 10 } },
]

const DEFAULTS = {
  assetBase: './layers',
  ext: 'webp',
  introDuration: 1900,   // ms per layer
  introStartDelay: 150,  // ms before the first layer starts
  scrollDistance: 0.75,  // fraction of hero height over which leaves fully exit
  smoothing: 0.12,       // 0..1, scroll inertia (lower = softer)
  objectPosition: 'center center', // must match how the base background is positioned
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOutQuint = (t) => 1 - Math.pow(1 - t, 5);
const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export function mountHeroLeaves(container, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const hero = opts.hero || container.parentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  container.classList.add('neem-leaves');
  container.setAttribute('aria-hidden', 'true');

  const layers = LEAF_LAYERS.map((cfg) => {
    const outer = document.createElement('div');
    outer.className = 'neem-leaf';
    outer.style.transformOrigin = cfg.origin;

    const inner = document.createElement('div');
    inner.className = 'neem-leaf__sway';
    inner.style.transformOrigin = cfg.origin;
    inner.style.setProperty('--sway-deg', `${cfg.sway.deg}deg`);
    inner.style.setProperty('--sway-dur', `${cfg.sway.dur}s`);

    const img = new Image();
    img.src = `${opts.assetBase}/${cfg.name}.${opts.ext}`;
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.style.objectPosition = opts.objectPosition;

    inner.appendChild(img);
    outer.appendChild(inner);
    container.appendChild(outer);
    return { cfg, outer, inner, img };
  });

  // water layer (drop + ripple) above the leaves; it fades in/out together with the leaves
  const water = document.createElement('div');
  water.className = 'neem-water';
  const waterImg = new Image();
  waterImg.src = `${opts.assetBase}/water.${opts.ext}`;
  waterImg.alt = '';
  waterImg.decoding = 'async';
  waterImg.draggable = false;
  waterImg.style.objectPosition = opts.objectPosition;
  water.appendChild(waterImg);
  container.appendChild(water);

  const applyWater = (k) => {
    // k: 0 = resting, 1 = hidden. Fades a little ahead of the leaves and sinks slightly.
    const e = easeInOutSine(clamp(k));
    water.style.transform = `translate3d(0, ${2.5 * e}%, 0) scale(${1 - 0.03 * e})`;
    water.style.opacity = String(1 - smoothstep(0.1, 0.65, k));
  };

  const apply = (layer, k) => {
    // k: 0 = resting, 1 = fully hidden
    const { out } = layer.cfg;
    const e = easeInOutSine(clamp(k));
    const x = out.x * e, y = out.y * e, r = out.r * e, s = 1 + (out.s - 1) * e;
    layer.outer.style.transform = `translate3d(${x}%, ${y}%, 0) rotate(${r}deg) scale(${s})`;
    layer.outer.style.opacity = String(1 - smoothstep(0.45, 1, k));
  };

  if (reduce) {
    layers.forEach((l) => apply(l, 0));
    applyWater(0);
    return () => { container.innerHTML = ''; };
  }

  layers.forEach((l) => apply(l, 1));
  applyWater(1);

  // wait for images so the intro never plays on empty boxes
  const ready = Promise.all([...layers.map((l) => l.img), waterImg].map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve())));

  let start = null, raf = 0, alive = true, swayOn = false;
  let scrollTarget = 0, scrollSmooth = 0;

  const readScroll = () => {
    const rect = hero.getBoundingClientRect();
    const dist = Math.max(1, hero.offsetHeight * opts.scrollDistance);
    scrollTarget = clamp(-rect.top / dist);
  };
  readScroll();
  scrollSmooth = scrollTarget;

  const tick = (now) => {
    if (!alive) return;
    if (start === null) start = now + opts.introStartDelay;
    scrollSmooth += (scrollTarget - scrollSmooth) * opts.smoothing;
    if (Math.abs(scrollTarget - scrollSmooth) < 0.0005) scrollSmooth = scrollTarget;

    let introDone = true;
    let kSum = 0;
    for (const l of layers) {
      const t = clamp((now - start - l.cfg.delay) / opts.introDuration);
      if (t < 1) introDone = false;
      const introOut = 1 - easeOutQuint(t);
      const scrollOut = clamp(scrollSmooth * l.cfg.scrollDepth);
      const k = Math.max(introOut, scrollOut);
      kSum += k;
      apply(l, k);
    }
    applyWater(kSum / layers.length);
    if (introDone && !swayOn) { swayOn = true; container.classList.add('is-swaying'); }
    raf = requestAnimationFrame(tick);
  };

  const onScroll = () => readScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  // pause the loop while the hero is far off-screen
  const io = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { if (!raf && alive) raf = requestAnimationFrame(tick); }
    else if (start !== null && performance.now() > start + 3000) { cancelAnimationFrame(raf); raf = 0; }
  }, { rootMargin: '200px' });

  ready.then(() => { if (alive) { raf = requestAnimationFrame(tick); io.observe(hero); } });

  return function destroy() {
    alive = false;
    cancelAnimationFrame(raf);
    io.disconnect();
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    container.classList.remove('is-swaying');
    container.innerHTML = '';
  };
}
