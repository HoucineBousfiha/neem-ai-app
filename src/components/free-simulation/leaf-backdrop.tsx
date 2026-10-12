import { Image } from "expo-image";
import { useWindowDimensions } from "react-native";

import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/** Leaves around the screen edges, behind the free simulation steps after the first. */
export function LeafBackdrop() {
  const colors = useThemeColors();
  const viewport = useWindowDimensions();
  return (
    <Image
      source={remoteImages.describeSkinBackdrop(viewport)}
      // These leaves are more saturated than the welcome backdrop; fade them to the same softness.
      style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity * 0.55 }}
      contentFit="cover"
      cachePolicy="memory-disk"
      priority="high"
    />
  );
}
