import { IMAGEKIT_ENDPOINT } from "@/lib/imagekit";

// Animated skin-profile illustration (design/neem-skin-profile-illustration): a description is
// typed, Neem AI builds the profile, concern chips and their severities pop in, then the face zone,
// on a 10 s loop. CSS animation inside the SVG, so it stays a plain <img> (isolated from the page;
// the SVG handles Reduce Motion itself). Its text is English, drawn as outlines. Its panels are
// drawn white, so dark mode dims them a little to sit calmly on the dark card.
// `orig-true` makes ImageKit serve the original SVG, not a PNG.
const SRC = `${IMAGEKIT_ENDPOINT}/neem/website/how-it-works/neem-skin-profile-v1.svg?tr=orig-true`;

/** The SVG has an 8 px transparent margin; the negative margins line its edges up with the card text. */
export function SkinProfileIllustration() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- an animated SVG must stay a plain <img>
    <img
      src={SRC}
      alt=""
      aria-hidden="true"
      width={498}
      height={270}
      draggable={false}
      loading="lazy"
      className="-mx-2 block h-auto w-[calc(100%+16px)] max-w-none select-none dark:brightness-[0.88]"
    />
  );
}
