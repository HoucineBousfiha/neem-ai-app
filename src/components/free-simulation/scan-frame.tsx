import { View, type ViewStyle } from "react-native";

import { useThemeColors } from "@/theme/colors";

const ARM = 46;
const STROKE = 3;
const RADIUS = 20;
// A faint, slightly wider dark line under each bracket keeps it visible over bright scenes,
// outlining only the stroke (a shadow on the view would shade the whole corner square).
const OUTLINE = 1;

type Corner = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

// Physical corners on purpose: the frame is symmetric, so RTL needs no flipping.
function corner(which: Corner, stroke: number, inset: number): ViewStyle {
  const top = which.startsWith("top");
  const left = which.endsWith("Left");
  return {
    position: "absolute",
    width: ARM + inset * 2,
    height: ARM + inset * 2,
    ...(top ? { top: -inset } : { bottom: -inset }),
    ...(left ? { left: -inset } : { right: -inset }),
    ...(top ? { borderTopWidth: stroke } : { borderBottomWidth: stroke }),
    ...(left ? { borderLeftWidth: stroke } : { borderRightWidth: stroke }),
    [`border${which[0].toUpperCase()}${which.slice(1)}Radius`]: RADIUS + inset,
  };
}

const CORNERS: Corner[] = ["topLeft", "topRight", "bottomLeft", "bottomRight"];

/** Four rounded corner brackets (lines only) that frame the product over the camera preview. */
export function ScanFrame({ width, height }: { width: number; height: number }) {
  const colors = useThemeColors();

  return (
    <View pointerEvents="none" style={{ width, height }}>
      {CORNERS.map((which) => (
        <View key={`${which}-outline`} style={[corner(which, STROKE + OUTLINE * 2, OUTLINE), { borderColor: colors.photoShadow }]} />
      ))}
      {CORNERS.map((which) => (
        <View key={which} style={[corner(which, STROKE, 0), { borderColor: colors.onPhoto }]} />
      ))}
    </View>
  );
}
