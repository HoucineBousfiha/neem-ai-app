import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { useAccount } from "@/lib/account";
import { useMarketCity } from "@/lib/marketplace/city";
import { useFollows, useSetFollow } from "@/lib/marketplace/follows";
import { useThemeColors } from "@/theme/colors";

/** Follow a shop, or stop. As wide in both states, so nothing moves when it changes; blank until it is known. */
export function FollowButton({ shop }: { shop: { slug: string; name: string } }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const city = useMarketCity();
  const { state } = useAccount();
  const follows = useFollows(city, state.status === "ready");
  const setFollow = useSetFollow(city);
  // Not read, and it can't be: the button still works.
  const known = follows.has(shop.slug);
  const on = known === true;
  const waiting = state.status === "loading" || (known === null && follows.state.status === "loading");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled: waiting }}
      accessibilityLabel={t(on ? "market.follows.unfollowShop" : "market.follows.followShop", { shop: shop.name })}
      disabled={waiting}
      hitSlop={4}
      onPress={() => setFollow(shop, !on)}
    >
      {({ pressed }) => (
        <View
          className={`h-10 min-w-[116px] items-center justify-center rounded-full px-5 ${on || waiting ? GLASS_LITE : ""}`}
          style={{ opacity: pressed ? 0.7 : 1, ...(!on && !waiting && { backgroundColor: colors.brand }) }}
        >
          <Text maxFontSizeMultiplier={1.2} className={`text-center font-sans-semibold text-[15px] ${on ? "text-heading" : "text-on-brand"}`} style={{ opacity: waiting ? 0 : 1 }}>
            {t(on ? "market.follows.following" : "market.follows.follow")}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
