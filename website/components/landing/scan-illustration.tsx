import { IMAGEKIT_ENDPOINT } from "@/lib/imagekit";

// Animated "scan a product" illustration (design/neem-scan-card): brackets lock onto the tube, a
// beam sweeps it, ingredient chips pop in and a check confirms, on a 5 s loop. The animation is CSS
// inside the SVG, so it stays a plain <img>: isolated from the page and still with Reduce Motion
// (the SVG handles that itself). `orig-true` makes ImageKit serve the original SVG, not a PNG.
const SRC = `${IMAGEKIT_ENDPOINT}/neem/website/how-it-works/neem-scan-v1.svg?tr=orig-true`;

export function ScanIllustration({ className = "" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- an animated SVG must stay a plain <img>
    <img
      src={SRC}
      alt=""
      aria-hidden="true"
      width={300}
      height={220}
      draggable={false}
      loading="lazy"
      className={`mx-auto block h-auto w-full max-w-[300px] select-none ${className}`}
    />
  );
}
