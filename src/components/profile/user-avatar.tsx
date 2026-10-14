import { useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { isPrivateRelayEmail } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";

function initials(first?: string | null, last?: string | null, email?: string) {
  const letters = [first, last]
    .map((part) => part?.trim()[0])
    .filter(Boolean)
    .join("");
  // A relay address's first letter is random: show the person symbol instead.
  return (letters || (isPrivateRelayEmail(email) ? "" : email?.trim()[0]) || "").toUpperCase();
}

/**
 * The user's photo when they have one (uploaded, or from Google/Apple), else their initials,
 * else a person symbol. Clerk always returns an image URL, so `hasImage` decides.
 */
export function UserAvatar({ size }: { size: number }) {
  const { user } = useUser();
  const colors = useThemeColors();
  const letters = initials(user?.firstName, user?.lastName, user?.primaryEmailAddress?.emailAddress);

  return (
    <View
      className="items-center justify-center overflow-hidden rounded-full bg-accent/30 dark:bg-surface-muted"
      style={{ width: size, height: size }}
    >
      {user?.hasImage ? (
        <Image
          source={user.imageUrl}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
        />
      ) : letters ? (
        <Text
          maxFontSizeMultiplier={1}
          className="font-sans-semibold text-heading"
          style={{ fontSize: Math.round(size * 0.4) }}
        >
          {letters}
        </Text>
      ) : (
        <SymbolView name={{ ios: "person.fill", android: "person" }} size={size * 0.5} tintColor={colors.heading} />
      )}
    </View>
  );
}
