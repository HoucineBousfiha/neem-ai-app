import { useUser } from "@clerk/expo";
import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { shownName, usePendingProfile } from "@/lib/profile-edits";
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
 * else a person symbol. Clerk always returns an image URL, so `hasImage` decides. A photo or name
 * being saved shows at once (profile-edits).
 */
export function UserAvatar({ size }: { size: number }) {
  const { user } = useUser();
  const colors = useThemeColors();
  const pending = usePendingProfile();
  const name = shownName(user, pending);
  const letters = initials(name.firstName, name.lastName, user?.primaryEmailAddress?.emailAddress);
  // undefined: nothing pending; null: being removed; a string: the new photo's local file.
  const photo = pending.image !== undefined ? pending.image : user?.hasImage ? user.imageUrl : null;

  return (
    <View
      className="items-center justify-center overflow-hidden rounded-full bg-accent/30 dark:bg-surface-muted"
      style={{ width: size, height: size }}
    >
      {photo ? (
        <Image
          source={photo}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
        />
      ) : letters ? (
        <Text
          maxFontSizeMultiplier={1}
          className="text-left font-sans-semibold text-heading"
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
