import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { LocationPin } from "@/components/market/location-pin";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic } from "@/lib/haptics";
import { setMarketCity, useMarketCity } from "@/lib/marketplace/city";
import { cityPickRequest } from "@/lib/marketplace/city-pick";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { isMarketLocale, pickLocalized } from "@/shared/marketplace";
import { TextInput } from "@/components/text-input";
import { useThemeColors } from "@/theme/colors";

/** Lower case without accents, so "fes" finds "Fès" and "meknes" finds "Meknès". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/**
 * The delivery city (PLAN.md 7.2), a sheet from Home's city chip: every city Neem's shops can serve,
 * searchable in any of the three languages. Picking one closes the sheet, and every price and delivery
 * fee follows. Opened with `?pick=1`, it picks a city for a form instead (city-pick.ts).
 */
export default function CityPicker() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const meta = useMarketplaceMeta();
  const marketCity = useMarketCity();
  const { pick: forForm } = useLocalSearchParams<{ pick?: string }>();
  const [request] = useState(() => (forForm ? cityPickRequest() : null));
  const current = request ? request.current : marketCity;
  const [query, setQuery] = useState("");
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";

  const cities = meta.status === "ready" ? meta.meta.cities.filter((city) => !request?.exclude?.includes(city.id)) : [];
  const needle = fold(query);
  const shown = needle ? cities.filter((city) => [city.id, ...Object.values(city.names)].some((name) => fold(name ?? "").includes(needle))) : cities;

  const pick = (id: string) => {
    if (id !== current) {
      selectionHaptic();
      if (request) request.onPick(id);
      else setMarketCity(id);
    }
    router.back();
  };

  // One scroll view, first in the sheet (native sheets size and drag by it), with the title and the
  // search as its sticky header so they stay put while the list scrolls under them.
  return (
    <ScrollView
      className="flex-1 bg-canvas"
      stickyHeaderIndices={[0]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
    >
      <View className="bg-canvas px-5 pb-3 pt-7">
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
          {request ? request.title : t("market.city.title")}
        </Text>
        <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
          {request ? request.subtitle : t("market.city.subtitle")}
        </Text>
        <View className={`mt-4 h-12 flex-row items-center gap-2.5 rounded-full px-4 ${GLASS_LITE}`}>
          <SymbolView name={{ ios: "magnifyingglass", android: "search" }} size={16} weight="semibold" tintColor={colors.foregroundMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("market.city.search")}
            placeholderTextColor={colors.foregroundMuted}
            accessibilityLabel={t("market.city.search")}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
            maxFontSizeMultiplier={1.2}
            className="h-full flex-1 text-left font-sans text-[16px] text-foreground"
          />
        </View>
      </View>

      <View className="px-5">
        {meta.status === "ready" ? (
          shown.length === 0 ? (
            <Text maxFontSizeMultiplier={1.3} className="py-6 text-left font-sans text-[15px] text-foreground-muted">
              {t("market.city.noMatch", { query: query.trim() })}
            </Text>
          ) : (
            <View accessibilityRole="radiogroup">
              {shown.map((city, index) => {
                const selected = city.id === current;
                return (
                  <View key={city.id}>
                    {index > 0 && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />}
                    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => pick(city.id)}>
                      {({ pressed }) => (
                        <View className="h-[52px] flex-row items-center gap-3" style={{ opacity: pressed ? 0.6 : 1 }}>
                          <LocationPin size={17} color={selected ? colors.brand : colors.foregroundSubtle} />
                          <Text
                            maxFontSizeMultiplier={1.3}
                            className={`flex-1 text-left text-[16px] ${selected ? "font-sans-semibold text-heading" : "font-sans text-foreground"}`}
                          >
                            {pickLocalized(city.names, locale)}
                          </Text>
                          {selected ? <SymbolView name={{ ios: "checkmark", android: "check" }} size={15} weight="bold" tintColor={colors.mark} /> : null}
                        </View>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )
        ) : meta.status === "error" ? (
          <View className="items-start gap-3 pt-3">
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] text-foreground-muted">
              {t("simulationFlow.errors.loadFailed")}
            </Text>
            <PrimaryButton compact label={t("simulationFlow.tryAgain")} onPress={meta.retry} />
          </View>
        ) : (
          <SkeletonGroup label={t("simulationFlow.loading")}>
            <View className="gap-4 pt-3">
              {[0, 1, 2, 3, 4, 5].map((row) => (
                <Skeleton key={row} height={20} width={`${60 - row * 5}%`} />
              ))}
            </View>
          </SkeletonGroup>
        )}
      </View>
    </ScrollView>
  );
}
