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
 * The backdrop behind scrolling pages (tabs, pushed pages). It stays put while content scrolls over
 * it, so it has to be easy on the eyes: the welcome leaves, softly blurred on the server and fainter,
 * under a canvas-colored veil that is clear at the top (the leaves frame the title) and calm through
 * the middle and bottom, where cards and text pass. Welcome and sign-in keep the full, sharp leaves.
 */
export function PageBackdrop() {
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
