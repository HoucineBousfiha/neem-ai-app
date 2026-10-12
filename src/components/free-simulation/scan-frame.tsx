import { View, type ViewStyle } from "react-native";

import { useThemeColors } from "@/theme/colors";

const ARM = 46;
const STROKE = 3;
const RADIUS = 20;

// Physical corners on purpose: the frame is symmetric, so RTL needs no flipping.
const CORNERS: ViewStyle[] = [
  { top: 0, left: 0, borderTopWidth: STROKE, borderLeftWidth: STROKE, borderTopLeftRadius: RADIUS },
  { top: 0, right: 0, borderTopWidth: STROKE, borderRightWidth: STROKE, borderTopRightRadius: RADIUS },
  { bottom: 0, left: 0, borderBottomWidth: STROKE, borderLeftWidth: STROKE, borderBottomLeftRadius: RADIUS },
  { bottom: 0, right: 0, borderBottomWidth: STROKE, borderRightWidth: STROKE, borderBottomRightRadius: RADIUS },
];

/** Four rounded corner brackets that frame the product over the camera preview. */
export function ScanFrame({ width, height }: { width: number; height: number }) {
  const colors = useThemeColors();

  return (
    <View pointerEvents="none" style={{ width, height }}>
      {CORNERS.map((corner, i) => (
        <View
          key={i}
          style={[
            {
              position: "absolute",
              width: ARM,
              height: ARM,
              borderColor: colors.onPhoto,
              // Keeps the brackets visible over bright, light-colored scenes.
              boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 6, color: colors.photoShadow }],
            },
            corner,
          ]}
        />
      ))}
    </View>
  );
}
