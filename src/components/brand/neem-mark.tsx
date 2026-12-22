import { useColorScheme } from "nativewind";
import { useId } from "react";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { palette } from "@/theme/colors";

import { MARK, MARK_SMALL } from "./neem-mark-paths";

// Small marks (under 48 pt) use the small cut: wider gaps and midribs, so the parts stay apart.
const SMALL = 48;

type Props = {
  size: number;
  /** "auto" follows the theme; "reversed" is the cream-and-sage version for forest or photo backdrops. */
  tone?: "auto" | "light" | "reversed";
  /** The Neem Plus symbol: a gold crescent and a gold plus sign beside its tip. */
  plus?: boolean;
  /** One-color silhouette (for icon tiles): every shape in this color. */
  color?: string;
};

/**
 * The Neem marketplace mark (design/new Logo/rebuild): a dropper and a pump bottle held by neem
 * leaves under a crescent, all inside one circle. With `plus`, the Neem Plus symbol. Drawn here, not
 * loaded as an image, so it stays sharp at every size and switches with the theme; the gaps between
 * the parts are cut out of the artwork, so the backdrop shows through.
 */
export function NeemMark({ size, tone = "auto", plus = false, color }: Props) {
  const { colorScheme } = useColorScheme();
  const reversed = tone === "reversed" || (tone === "auto" && colorScheme === "dark");
  const colors = reversed ? palette.dark : palette.light;
  const paths = size < SMALL ? MARK_SMALL : MARK;
  // Gradient ids must be unique on web, where every SVG shares one document.
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const leafId = `neem-leaf-${id}`;
  const moonId = `neem-moon-${id}`;

  const leaf = color ?? `url(#${leafId})`;
  const moon = color ?? `url(#${moonId})`;
  const bottle = color ?? colors.markBottle;
  const [moonHi, moonLo] = plus ? [colors.markGoldHi, colors.markGoldLo] : [colors.markMoonHi, colors.markMoonLo];

  return (
    <Svg width={size} height={size} viewBox="8 8 240 240" accessibilityElementsHidden importantForAccessibility="no">
      {!color && (
        <Defs>
          <LinearGradient id={leafId} x1="40" y1="90" x2="200" y2="250" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.markLeafHi} />
            <Stop offset="1" stopColor={colors.markLeafLo} />
          </LinearGradient>
          <LinearGradient id={moonId} x1="40" y1="20" x2="200" y2="120" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={moonHi} />
            <Stop offset="1" stopColor={moonLo} />
          </LinearGradient>
        </Defs>
      )}
      <Path d={paths.crescent} fill={moon} />
      <Path d={paths.dropper} fill={bottle} />
      <Path d={paths.pump} fill={bottle} />
      <Path d={paths.upper} fill={leaf} />
      <Path d={paths.lower} fill={leaf} />
      <Path d={paths.big} fill={leaf} />
      {plus && <Path d={paths.plus} fill={moon} />}
    </Svg>
  );
}
