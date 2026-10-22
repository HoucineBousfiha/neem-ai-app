import { useColorScheme } from "nativewind";
import { useId } from "react";
import Svg, { G, Mask, Path, Rect } from "react-native-svg";

import { palette } from "@/theme/colors";

// Geometry from the final logo files (assets/Neem-Logo-Assets/…/04_Symbol): two forms, skin and
// product, meeting around a neem leaf. Drawn here, not loaded as an image, so it stays sharp at
// every size and switches with the theme.
export const FORM = "M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z";
export const LEAF = "M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z";
export const VEIN = "M47.5 80C51.5 63 60 51 73 41.5";
export const BACK_FORM = "translate(73 71) rotate(-42) scale(1.08)";
export const FRONT_FORM = "translate(47 49) rotate(-42) scale(1.08)";
// Neem Plus: the same symbol with a plus sign at the top right (thicker when small).
const PLUS_SIGN = "M100 16v14M93 23h14";
const PLUS_SIGN_SMALL = "M100 13v20M90 23h20";
// Small marks (under 48 pt) drop the vein and widen the gap so the three forms stay separate.
const SMALL = 48;
// Under 24 pt the plus sign gets its heavier silhouette cut.
const TINY = 24;

type Props = {
  size: number;
  /** "auto" follows the theme; "reversed" is the cream version for forest or photo backdrops. */
  tone?: "auto" | "light" | "reversed";
  /** The Neem Plus symbol: honey back form and a plus sign. */
  plus?: boolean;
  /** One-color silhouette (for icon tiles): every shape in this color, the back form lighter. */
  color?: string;
};

/**
 * The Neem symbol, or the Neem Plus symbol with `plus`. The gap around the leaf (and, in the
 * light version, its vein) is cut out of the artwork, so the backdrop shows through, whether
 * that's the canvas, glass or a photo.
 */
export function NeemMark({ size, tone = "auto", plus = false, color }: Props) {
  const { colorScheme } = useColorScheme();
  const reversed = tone === "reversed" || (tone === "auto" && colorScheme === "dark");
  const colors = reversed ? palette.dark : palette.light;
  const small = size < SMALL;
  // Mask ids must be unique on web, where every SVG shares one document.
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gapId = `neem-gap-${id}`;
  const veinId = `neem-vein-${id}`;

  const back = color ?? (plus ? colors.plusHoney : colors.logoBack);
  const front = color ?? colors.logoFront;
  const leaf = color ?? colors.logoLeaf;
  const accent = color ?? (plus ? colors.plusHoney : colors.logoVein);
  const showVein = !small;
  // The light version and silhouettes cut the vein out; the reversed one draws it.
  const knockOutVein = showVein && (!reversed || !!color);

  return (
    <Svg
      width={size}
      height={size}
      viewBox={plus ? "16 12 92 92" : "16 17 86 86"}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Mask id={gapId} maskUnits="userSpaceOnUse" x={-20} y={-20} width={160} height={160}>
        <Rect x={-20} y={-20} width={160} height={160} fill="#fff" />
        <Path d={LEAF} fill="#000" stroke="#000" strokeWidth={small ? 7 : 6} strokeLinejoin="round" />
      </Mask>
      {knockOutVein && (
        <Mask id={veinId} maskUnits="userSpaceOnUse" x={-20} y={-20} width={160} height={160}>
          <Rect x={-20} y={-20} width={160} height={160} fill="#fff" />
          <Path d={VEIN} fill="none" stroke="#000" strokeWidth={1.8} strokeLinecap="round" />
        </Mask>
      )}
      <G mask={`url(#${gapId})`}>
        <Path transform={BACK_FORM} d={FORM} fill={back} opacity={color ? 0.45 : 1} />
        <Path transform={FRONT_FORM} d={FORM} fill={front} />
      </G>
      <G mask={knockOutVein ? `url(#${veinId})` : undefined}>
        <Path d={LEAF} fill={leaf} />
      </G>
      {showVein && !knockOutVein && (
        <Path d={VEIN} fill="none" stroke={accent} strokeWidth={1.8} strokeLinecap="round" />
      )}
      {plus && (
        <Path
          d={size < TINY ? PLUS_SIGN_SMALL : PLUS_SIGN}
          stroke={color ?? colors.plusHoney}
          strokeWidth={size < TINY ? 7 : 3.2}
          strokeLinecap="round"
          fill="none"
        />
      )}
    </Svg>
  );
}
