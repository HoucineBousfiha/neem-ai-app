import Svg, { Path } from "react-native-svg";

import { useThemeColors } from "@/theme/colors";

import { LEAF, VEIN } from "./legacy-symbol";

/**
 * The leaf glyph: the Neem mark's heart, alone (logo system, "in-app silhouettes"). For badges and
 * tiny spaces, e.g. beside "Neem Assistant". Forest leaf with a cream vein; reversed in dark mode.
 */
export function NeemLeaf({ size }: { size: number }) {
  const colors = useThemeColors();
  return (
    <Svg width={size} height={size} viewBox="30 33 54 54" accessible={false}>
      <Path d={LEAF} fill={colors.logoFront} />
      <Path d={VEIN} fill="none" stroke={colors.canvas} strokeWidth={2.6} strokeLinecap="round" />
    </Svg>
  );
}
