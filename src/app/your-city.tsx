import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { locationMessage } from "@/components/market/location-message";
import { LocationPin } from "@/components/market/location-pin";
import { PulseDots } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { successHaptic } from "@/lib/haptics";
import { setMarketArea } from "@/lib/marketplace/city";
import { openCities, useCityNames } from "@/lib/marketplace/city-names";
import { type Located, locateCity } from "@/lib/marketplace/locate";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { startingArea } from "@/shared/marketplace/area";
import { useThemeColors } from "@/theme/colors";

/**
 * The first question (PLAN.md 7.17): where the person is, so the marketplace opens on what is
 * delivered there. It says why before the phone asks for the location, choosing the city by hand is
 * always next to it, and the answer comes with how to see other cities, or all of them.
 */
export default function YourCity() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const meta = useMarketplaceMeta();
  const names = useCityNames();
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState<Located | null>(null);
  const cities = meta.status === "ready" ? meta.meta.cities : [];

  const found = located?.status === "found" ? located.cityId : null;
  const failed = located && located.status !== "found" ? located : null;
  const area = found ? startingArea(found, cities) : null;

  const locate = async () => {
    if (meta.status === "error") meta.retry();
    if (meta.status !== "ready") return;
    setLocating(true);
    const result = await locateCity(cities);
    setLocating(false);
    setLocated(result);
    if (result.status === "found") {
      successHaptic();
      setMarketArea(startingArea(result.cityId, cities));
    }
  };
  // This page closes first, so Home is what's behind the sheet.
  const choose = () => {
    router.back();
    openCities();
  };

  const title = found ? t("market.city.foundTitle", { city: names.cityName(found) }) : t("market.city.askTitle");
  const body = found ? t(area?.shown ? "market.city.foundBody" : "market.city.foundNone", { city: names.cityName(found) }) : t("market.city.askBody");

  return (
    <View className="flex-1 bg-canvas" style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 12 }}>
      <ScrollView className="flex-1" contentContainerClassName="grow items-center justify-center px-8 py-8" showsVerticalScrollIndicator={false}>
        <View className="h-[88px] w-[88px] items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
          <LocationPin size={40} color={colors.brand} />
        </View>
        <Animated.View key={found ?? "ask"} entering={FadeIn.duration(220)} className="mt-7 items-center">
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[25px] leading-[32px] text-heading">
            {title}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-3 text-center font-sans text-[16px] leading-[24px] text-foreground-muted">
            {body}
          </Text>
        </Animated.View>
        {failed && (
          <Animated.View entering={FadeIn.duration(200)} className="mt-6 w-full items-center rounded-[14px] bg-surface-muted px-4 py-3.5">
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="text-center font-sans text-[15px] leading-[21px] text-foreground">
              {locationMessage(t, failed)}
            </Text>
            {failed.status === "denied" && failed.settings && (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void Linking.openSettings()} className="mt-2 active:opacity-60">
                <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[15px] text-mark">
                  {t("market.explore.openSettings")}
                </Text>
              </Pressable>
            )}
          </Animated.View>
        )}
      </ScrollView>

      <View className="gap-3 px-6">
        {found ? (
          <>
            <PrimaryButton label={t("market.city.start")} onPress={() => router.back()} />
            <Secondary label={t("market.city.addCities")} onPress={choose} />
          </>
        ) : locating || (meta.status === "loading" && !failed) ? (
          <View accessibilityLiveRegion="polite" className="h-[116px] items-center justify-center gap-3">
            <PulseDots />
            {locating && (
              <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-medium text-[15px] text-foreground-muted">
                {t("market.explore.locating")}
              </Text>
            )}
          </View>
        ) : failed ? (
          <>
            <PrimaryButton label={t("market.city.askChoose")} onPress={choose} />
            <Secondary label={t("market.city.locate")} onPress={() => void locate()} />
          </>
        ) : (
          <>
            <PrimaryButton label={t("market.city.locate")} onPress={() => void locate()} />
            <Secondary label={t("market.city.askChoose")} onPress={choose} />
          </>
        )}
      </View>
    </View>
  );
}

function Secondary({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className={`h-[52px] items-center justify-center rounded-full active:opacity-60 ${GLASS_LITE}`}>
      <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[16px] text-heading">
        {label}
      </Text>
    </Pressable>
  );
}
