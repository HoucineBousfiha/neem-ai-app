import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { LOCKED_BLUR } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

import type { FaceGeometry } from "./compare-viewer";

// Square crop around the head: the face spans this fraction of the image width, centered between
// the top of the hair and the chin.
const HEAD_WIDTH = 0.72;

/**
 * Rounded thumbnail of one frame of a simulation (Day 0 is the face model's own photo). Shows the
 * photo's studio background, and nothing else, while a frame isn't generated yet. `locked` (a
 * Neem Plus day) blurs the source and sets a small lock on it.
 */
export function FaceThumb({
  source,
  geometry,
  size,
  radius = 18,
  label,
  locked = false,
}: {
  source: ImageSource | null;
  geometry: FaceGeometry;
  size: number;
  radius?: number;
  label?: string;
  locked?: boolean;
}) {
  const colors = useThemeColors();
  const imageWidth = size / HEAD_WIDTH;
  const imageHeight = imageWidth * geometry.aspect;
  const centerY = (geometry.top + geometry.chin) / 2;
  const style = {
    position: "absolute",
    width: imageWidth,
    height: imageHeight,
    top: size / 2 - imageHeight * centerY,
    // Symmetric offset: the same in LTR and RTL.
    left: (size - imageWidth) / 2,
  } as const;

  return (
    <View
      accessible={!!label}
      accessibilityRole={label ? "image" : undefined}
      accessibilityLabel={label}
      className={`overflow-hidden ${GLASS_LITE}`}
      style={{ width: size, height: size, borderRadius: radius, backgroundColor: geometry.background }}
    >
      {source && (
        <Image
          source={source}
          style={style}
          contentFit="contain"
          transition={200}
          cachePolicy="memory-disk"
          blurRadius={locked ? LOCKED_BLUR.thumb : undefined}
        />
      )}
      {locked && (
        <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
          <View className={`h-8 w-8 items-center justify-center rounded-full ${GLASS_LITE}`}>
            <SymbolView name={{ ios: "lock.fill", android: "lock" }} size={14} tintColor={colors.mark} />
          </View>
        </View>
      )}
    </View>
  );
}
