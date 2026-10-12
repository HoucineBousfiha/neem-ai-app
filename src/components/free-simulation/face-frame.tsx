import { Image } from "expo-image";
import { View } from "react-native";

import { remoteImages } from "@/lib/remote-images";

const CORNER = 30;
const INSET = 16;
const STROKE = 2.5;

// Scan-frame corners on physical sides. RTL swaps border sides but not left/right positions, so
// the frame is pinned to LTR below; being symmetric, it looks the same in both directions.
const corners = [
  { top: INSET, left: INSET, borderTopWidth: STROKE, borderLeftWidth: STROKE, borderTopLeftRadius: 10 },
  { top: INSET, right: INSET, borderTopWidth: STROKE, borderRightWidth: STROKE, borderTopRightRadius: 10 },
  { bottom: INSET, left: INSET, borderBottomWidth: STROKE, borderLeftWidth: STROKE, borderBottomLeftRadius: 10 },
  { bottom: INSET, right: INSET, borderBottomWidth: STROKE, borderRightWidth: STROKE, borderBottomRightRadius: 10 },
] as const;

/** The chosen face in a rounded card, with white scan-frame corners. */
export function FaceFrame({ imagePath, width, height, label }: { imagePath?: string; width: number; height: number; label: string }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      className="overflow-hidden rounded-[22px] bg-surface-muted"
      style={{ width, height, direction: "ltr" }}
    >
      {imagePath && (
        <Image
          source={remoteImages.faceModel(imagePath, width)}
          style={{ flex: 1 }}
          contentFit="cover"
          contentPosition={{ top: "30%", left: "50%" }}
          transition={180}
          cachePolicy="memory-disk"
        />
      )}
      {/* Hairline glass rim along the photo edge. */}
      <View pointerEvents="none" className="absolute inset-0 rounded-[22px] border border-on-photo/35" />
      {corners.map((corner, i) => (
        <View
          key={i}
          pointerEvents="none"
          className="absolute border-on-photo/90"
          style={{ width: CORNER, height: CORNER, ...corner }}
        />
      ))}
    </View>
  );
}
