import { Image } from "@/components/app-image";
import { useWindowDimensions } from "react-native";

import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/**
 * Leaves around the screen edges, behind the free simulation steps after the first. With `origin`
 * (a view's top-left corner on screen), it draws the same full-screen leaves shifted so that, inside
 * that view, they line up exactly with the backdrop behind it: a layer that carries the leaves over
 * something opaque (e.g. a video) without a seam.
 */
export function LeafBackdrop({ origin }: { origin?: { x: number; y: number } } = {}) {
  const colors = useThemeColors();
  const viewport = useWindowDimensions();
  return (
    <Image
      source={remoteImages.describeSkinBackdrop(viewport)}
      // These leaves are more saturated than the welcome backdrop; fade them to the same softness.
      style={[
        { position: "absolute", opacity: colors.leavesOpacity * 0.55 },
        origin ? { left: -origin.x, top: -origin.y, width: viewport.width, height: viewport.height } : { inset: 0 },
      ]}
      contentFit="cover"
      cachePolicy="memory-disk"
      priority="high"
    />
  );
}
