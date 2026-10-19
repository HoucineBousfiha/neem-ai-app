# Task: animate the leaves in the Neem landing-page hero

You are integrating an animated background into the **hero section** (the top section with
"Real results. Previewed with AI." and the phone mockup) of the Neem landing page.

Today the hero uses one static background image (cream backdrop, water drop + ripple, leaves on
the left and right). This package replaces it with the **same image split into layers**, so the
leaves can move independently.

## The behaviour to implement (already written for you in `code/`)

1. **Page load** – the hero starts as a clean cream backdrop (no leaves, no water drop). The leaf
   clusters then slide in smoothly from their corners (top-left, bottom-left,
   right side), staggered by ~80–160 ms, ~1.9 s each, ease-out. The water drop + ripple fade in
   with them.
2. **At rest** – a very slow, subtle sway (< 1°) so the scene feels alive.
3. **Scroll down** – the leaves drift back out toward their corners and fade (the water drop and
   ripple fade out with them), driven by scroll
   position (fully gone after ~75 % of the hero's height).
4. **Scroll up** – they come back. It is reversible because it is tied to scroll position, not a
   one-shot animation.
5. **`prefers-reduced-motion: reduce`** – leaves are shown at rest, no motion at all.

Watch `preview/neem-hero-leaves-preview.mp4` to see the target motion.

## Package contents

```
layers/                      all 1672x941, identical framing, stack 1:1
  base.webp                  clean cream plate (no leaves, no water) -> hero CSS background
  leaf-left-top.webp         transparent leaf layer
  leaf-left-bottom.webp      transparent leaf layer
  leaf-right.webp            transparent leaf layer (whole right-hand foliage + branch)
  water.webp                 drop + ripple, sits ABOVE the leaves, fades with them
  *.png / base.jpg           lossless / fallback copies of the same layers
code/
  neem-hero-leaves.js        framework-free module: mountHeroLeaves(container, options)
  neem-hero-leaves.css       styles (hero background, layer stacking, sway keyframes)
  HeroLeaves.jsx             React wrapper (works with Chakra UI / Next.js client components)
demo/index.html              minimal working page (serve the package root, open /demo/)
preview/                     MP4 of the motion
source/                      original background image + the Python script that cut the layers
```

## Integration steps

1. Copy `layers/*.webp` into the site's static assets, e.g. `public/assets/hero/`.
2. Copy `code/neem-hero-leaves.js`, `code/neem-hero-leaves.css` and (React) `code/HeroLeaves.jsx`
   next to the hero component.
3. In `neem-hero-leaves.css`, change the `url('../layers/base.webp')` in `.neem-hero` to the real
   asset path (e.g. `url('/assets/hero/base.webp')`). Remove the old static hero background image.
4. Give the hero section the class `neem-hero` (it needs `position: relative; overflow: hidden`
   — the CSS sets this).
5. Render the leaves container as the **first child** of the hero, before the headline/buttons/
   phone mockup. The CSS keeps all other hero children above it (`z-index: 1`).

   React / Chakra:
   ```jsx
   import { useRef } from 'react';
   import HeroLeaves from './HeroLeaves';

   export default function Hero() {
     const heroRef = useRef(null);
     return (
       <Box as="section" ref={heroRef} className="neem-hero" minH="100vh">
         <HeroLeaves heroRef={heroRef} assetBase="/assets/hero" />
         {/* existing headline, store buttons, trust row, phone mockup … */}
       </Box>
     );
   }
   ```

   Plain JS:
   ```js
   import { mountHeroLeaves } from './neem-hero-leaves.js';
   mountHeroLeaves(document.querySelector('#hero .neem-leaves'), {
     hero: document.querySelector('#hero'),
     assetBase: '/assets/hero',
   });
   ```
6. Preload the images in the document head so the intro starts instantly:
   `base.webp`, `leaf-left-top.webp`, `leaf-left-bottom.webp`, `leaf-right.webp`, `water.webp`
   (`<link rel="preload" as="image" href="…">`).

## Rules that must not be broken

- **Same framing for every layer.** The base background and every layer image must use the same
  sizing and position: `background-size: cover; background-position: center` on the hero and
  `object-fit: cover; object-position: center` on the layer images (already in the CSS). If you
  change one, change all, or the leaves will not line up with the backdrop. To shift the crop, pass
  `objectPosition` to `mountHeroLeaves` and use the same value for `background-position`.
- **Keep the stacking order** in `LEAF_LAYERS` (left-top, left-bottom, right) and keep
  `water` on top. The layers were cut so they recompose the original image exactly in this
  order.
- Do not add CSS `transition` on `.neem-leaf` — the JS sets transforms every frame.
- Keep the leaves container `pointer-events: none` so it never blocks the buttons.
- Don't put `filter: blur()` on the layers; they are full-viewport and it is expensive on mobile.

## Tuning knobs (`mountHeroLeaves` options / `LEAF_LAYERS`)

| Option | Default | Effect |
|---|---|---|
| `introDuration` | `1900` ms | how long each cluster takes to slide in |
| `introStartDelay` | `150` ms | pause before the first cluster moves |
| `scrollDistance` | `0.75` | fraction of hero height scrolled until leaves are fully gone |
| `smoothing` | `0.12` | scroll inertia, lower = softer / laggier |
| `objectPosition` | `'center center'` | crop anchor, must match the hero `background-position` |
| `LEAF_LAYERS[].out` | — | where each cluster sits when hidden (x/y in % of hero, rotation, scale) |
| `LEAF_LAYERS[].delay` | — | stagger of the intro per cluster |
| `LEAF_LAYERS[].scrollDepth` | ~1.0–1.15 | >1 = leaves faster on scroll (parallax depth) |
| `LEAF_LAYERS[].sway` | — | idle sway angle and period |

## Done when

- On first load the leaves are hidden, then glide in without any flash of the static image.
- Scrolling down removes them smoothly; scrolling up brings them back; no jitter.
- At rest the hero looks identical to the original static background.
- The headline, buttons and phone mockup stay above the leaves and remain clickable.
- With reduced motion enabled in the OS, nothing animates.
- No layout shift, no console errors; works on mobile widths (the cover crop just trims the sides).
