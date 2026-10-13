import { Image } from "expo-image";
import { View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { remoteImages } from "@/lib/remote-images";
import { LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

import { FACE_ASPECT } from "./compare-viewer";

// Square crop around the head: the face spans this fraction of the image width, centered on
// this point of the image height (between the hair and the chin).
const HEAD_WIDTH = 0.7;
const HEAD_CENTER_Y = 0.43;

/**
 * Rounded thumbnail of the simulated face on one frame (0…3). Days 30 and 60 are blends of the
 * Day 0 and Day 90 faces until generated frames exist, as in the viewer.
 */
export function FaceThumb({
  frame,
  size,
  radius = 18,
  label,
}: {
  frame: number;
  size: number;
  radius?: number;
  label?: string;
}) {
  const colors = useThemeColors();
  const imageWidth = size / HEAD_WIDTH;
  const imageHeight = imageWidth * FACE_ASPECT;
  const style = {
    position: "absolute",
    width: imageWidth,
    height: imageHeight,
    top: size / 2 - imageHeight * HEAD_CENTER_Y,
    // Symmetric offset: the same in LTR and RTL.
    left: (size - imageWidth) / 2,
  } as const;

  return (
    <View
      accessible={!!label}
      accessibilityRole={label ? "image" : undefined}
      accessibilityLabel={label}
      className={`overflow-hidden ${GLASS_LITE}`}
      style={{ width: size, height: size, borderRadius: radius }}
    >
      {/* Same warm studio as the viewer, so the transparent faces sit on it in both modes. */}
      <View
        className="absolute inset-0"
        style={{ backgroundColor: colors.studio }}
      />
      <Image
        source={remoteImages.simulationDay0(imageWidth)}
        style={style}
        contentFit="contain"
        cachePolicy="memory-disk"
      />
      {frame > 0 && (
        <Image
          source={remoteImages.simulationDay90(imageWidth)}
          style={[style, { opacity: frame / LAST_FRAME }]}
          contentFit="contain"
          cachePolicy="memory-disk"
        />
      )}
    </View>
  );
}
