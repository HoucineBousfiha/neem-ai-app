import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/**
 * Square product picture: the photo just taken on this device (the product the user is setting up),
 * else the stored ImageKit photo (or a ready `source`, e.g. the user's own signed photo), else a
 * drop glyph.
 */
export function ProductThumb({
  imagePath,
  photoUri,
  source: given,
  size,
  radius = 16,
}: {
  imagePath: string | null;
  photoUri?: string | null;
  source?: ImageSource | null;
  size: number;
  radius?: number;
}) {
  const colors = useThemeColors();
  const source = photoUri ? { uri: photoUri } : imagePath ? remoteImages.product(imagePath, size) : (given ?? null);

  return (
    <View
      className={`items-center justify-center overflow-hidden ${GLASS_LITE}`}
      style={{ width: size, height: size, borderRadius: radius }}
    >
      {source ? (
        <Image source={source} style={{ width: size, height: size }} contentFit="cover" cachePolicy="memory-disk" />
      ) : (
        <SymbolView name={{ ios: "drop", android: "water_drop" }} size={Math.round(size * 0.4)} tintColor={colors.mark} />
      )}
    </View>
  );
}
