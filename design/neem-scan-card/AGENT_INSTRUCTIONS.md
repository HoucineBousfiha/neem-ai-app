# Task: animate the "Scan a product" card (How it works, step 03)

Replace the static illustration at the bottom of card **03 "Scan a product"** (the dashed scan box
and the product tube) with the animated illustration in this package.

## What it shows (5 s loop, transparent background)

1. Viewfinder corner brackets lock onto the product tube.
2. A green scan beam sweeps down the tube; the label lines light up as it passes.
3. A soft capture flash.
4. Three "detected ingredient" chips pop in to the right, one by one (no text, so it works in
   every language).
5. A green check badge confirms; everything fades and the loop restarts.

With `prefers-reduced-motion: reduce`, it shows the finished state (brackets, chips, check) with
no motion.

## Files

- `neem-scan.svg` – **use this.** 8 KB, vector, animation is CSS inside the SVG, so it plays even
  as a plain `<img>`. viewBox 300x220.
- `neem-scan.webp` – animated WebP fallback (600x440 = 2x of 300x220, transparent, ~0.7 MB). Only
  for places where SVG animation is not suitable (e.g. some WebViews / native image views).
- `ScanIllustration.jsx` – Chakra UI component that renders the SVG.
- `demo.html` – the card rebuilt with the illustration, open it directly in a browser.

## Integration

1. Copy `neem-scan.svg` (and optionally `neem-scan.webp`) to `public/assets/how-it-works/`.
2. In the How-it-works card for step 03, remove the old dashed scan box + tube illustration and
   render `<ScanIllustration />` in its place (bottom of the card, centred).
   Without the component: `<img src="/assets/how-it-works/neem-scan.svg" alt="" aria-hidden="true" width="300" height="220" style="width:100%;height:auto" />`
3. Keep it as an `<img>` (or CSS background). Do not inline it into the JSX — the inline `<style>`
   would leak into the page; as an `<img>` it is fully isolated.
4. Keep the card's own background; the illustration is transparent and uses the card palette
   (deep green `#2f5d3a`, sage `#c5d6c0`, cream).

## Done when

- The card looks like the original layout, with the animation in place of the static drawing.
- It loops smoothly with no jump, stays sharp on retina and at any card width.
- No layout shift (width/height attributes are set).
- With reduced motion enabled, it is static.
