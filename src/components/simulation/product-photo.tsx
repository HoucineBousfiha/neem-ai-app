import { SymbolView } from "expo-symbols";
import { View } from "react-native";

import { Image } from "@/components/app-image";
import { useThemeColors } from "@/theme/colors";

/**
 * A simulated product's photo (signed URL that changes daily: cached under its stable file path),
 * or a drop when it has none (a listing without images). Fills its parent.
 */
export function ProductPhoto({ url, iconSize = 18 }: { url: string | null; iconSize?: number }) {
  const colors = useThemeColors();
  if (!url) {
    return (
      <View className="flex-1 items-center justify-center" style={{ width: "100%", height: "100%" }}>
        <SymbolView name={{ ios: "drop", android: "water_drop" }} size={iconSize} weight="light" tintColor={colors.mark} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: url, cacheKey: url.split("?")[0] }}
      style={{ width: "100%", height: "100%" }}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={200}
    />
  );
}
