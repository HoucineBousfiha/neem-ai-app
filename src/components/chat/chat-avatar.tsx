import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { Image } from "@/components/app-image";
import { imageKitUrl } from "@/lib/imagekit";
import { shopInitials } from "@/lib/marketplace/catalog";
import { useThemeColors } from "@/theme/colors";

/**
 * Who a chat is with: a shop's logo or its initials, a buyer's initials (or a person, without a
 * name). The green dot: they have Neem open right now.
 */
export function ChatAvatar({ name, logoPath, size, online = false }: { name: string | null; logoPath: string | null; size: number; online?: boolean }) {
  const colors = useThemeColors();
  const shape = { width: size, height: size, borderRadius: size / 2 };
  const dot = Math.max(12, Math.round(size * 0.28));
  return (
    <View style={{ width: size, height: size }}>
      {logoPath ? (
        <Image source={{ uri: imageKitUrl(logoPath, { width: size * 3 }) }} style={shape} contentFit="cover" accessible={false} />
      ) : (
        <View className="items-center justify-center" style={{ ...shape, backgroundColor: name ? colors.brand : colors.marketBadge }}>
          {name ? (
            <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-on-brand" style={{ fontSize: size * 0.36 }}>
              {shopInitials(name)}
            </Text>
          ) : (
            <SymbolView name={{ ios: "person.fill", android: "person" }} size={size * 0.45} tintColor={colors.mark} />
          )}
        </View>
      )}
      {online && <View className="absolute bottom-0 end-0 rounded-full border-2 border-canvas bg-success" style={{ width: dot, height: dot }} />}
    </View>
  );
}
