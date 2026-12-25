import { useWindowDimensions, View } from "react-native";

import { Image } from "@/components/app-image";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/** Hex alpha ("CC") for a 0–1 opacity, appended to a #RRGGBB token. */
const alpha = (value: number) =>
  Math.round(Math.min(1, Math.max(0, value)) * 255)
    .toString(16)
    .padStart(2, "0");

/**
 * The leaves behind Home, and only Home: they give the first page its Neem look, while every other
 * page keeps the plain canvas. They stay put while the content scrolls over them, softly blurred and
 * faint, under a canvas-colored veil that is clear at the top and calm where products and text pass.
 */
export function HomeLeaves() {
  const colors = useThemeColors();
  const viewport = useWindowDimensions();
  const veil = colors.canvas;
  const strong = alpha(colors.pageVeil);
  const soft = alpha(colors.pageVeil * 0.75);

  return (
    <View pointerEvents="none" style={{ position: "absolute", inset: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View className="absolute inset-0 bg-canvas" />
      <Image
        source={remoteImages.pageLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.pageLeavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
        priority="high"
      />
      <View
        style={{
          position: "absolute",
          inset: 0,
          experimental_backgroundImage: `linear-gradient(180deg, ${veil}00 0%, ${veil}${soft} 22%, ${veil}${strong} 45%, ${veil}${strong} 75%, ${veil}${soft} 100%)`,
        }}
      />
    </View>
  );
}
