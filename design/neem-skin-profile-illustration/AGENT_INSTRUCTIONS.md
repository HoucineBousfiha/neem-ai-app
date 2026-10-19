# Task: animated illustration inside the "Your skin profile" card

Keep the card's HTML **title** ("Your skin profile"), **grey intro text** and the
"A cosmetic profile, not a medical diagnosis." note exactly as they are.

Replace only the static block between the intro text and the note — the description input, the
four concern chips (Acne / Blackheads / Excess oil / Dark spots) and the "Forehead · T-zone" box —
with the illustration file in this package.

## What the illustration does (10 s loop, transparent background)

1. Empty input with its placeholder → "Acne on my forehead, oily skin" is typed with a caret.
2. The input glows, the sparkle button turns green, a "Building your skin profile" shimmer runs.
3. The four concern chips pop in one by one, each severity badge (Moderate / Mild) right after.
4. The "Forehead · T-zone" card slides in, the title gets a green underline, the card outline pulses.
5. Everything fades out and the loop restarts.

`prefers-reduced-motion: reduce` → the finished state is shown, no motion.

## Files

- `neem-skin-profile.svg` — **use this.** One self-contained file (~70 KB), all text converted to
  vector outlines (Inter), so it looks identical on every device and needs no fonts. The animation
  is CSS inside the SVG, so it plays as a plain `<img>`. Size 498×270 (includes an 8 px
  transparent margin on every side so the focus glow is never cut off).
- `neem-skin-profile.webp` — animated WebP fallback (2× resolution, transparent) for places where SVG
  animation isn't suitable (e.g. native image views in the mobile app).
- `SkinProfileIllustration.jsx` — Chakra UI component.
- `demo.html` — the card rebuilt with the HTML title/text and the illustration; open it in a browser.

## Integration

1. Copy `neem-skin-profile.svg` (and optionally the `.webp`) to `public/assets/how-it-works/`.
2. In the "Your skin profile" card, delete the static input, chips and zone box.
3. Between the intro paragraph and the disclaimer, render:
   ```jsx
   <SkinProfileIllustration />
   ```
   or plain HTML:
   ```html
   <img src="/assets/how-it-works/neem-skin-profile.svg" alt="" aria-hidden="true"
        width="498" height="270"
        style="display:block;width:calc(100% + 16px);height:auto;margin:0 -8px" />
   ```
   The `calc(100% + 16px)` and `margin: 0 -8px` pull the built-in 8 px margin outside the
   content column, so the input's edges line up exactly with the card text.
4. Keep it as an `<img>` (not inlined JSX) so its internal styles stay isolated from the page.

## Notes

- The text inside the illustration is English and drawn as shapes. For other languages, generate a
  copy per language (the content strings are at the top of `build_svg.py` in `source/`, run it with
  Python + fontTools) and switch the `src` by locale.
- Width/height attributes are set → no layout shift.

## Done when

- Title, intro text and disclaimer are unchanged HTML; the middle of the card animates.
- The illustration's left/right edges line up with the text column.
- It loops smoothly; reduced motion shows the static final state; no console errors.
