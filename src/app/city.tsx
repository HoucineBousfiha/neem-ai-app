import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { TFunction } from "i18next";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { LocationPin } from "@/components/market/location-pin";
import { locationMessage } from "@/components/market/location-message";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { TextInput } from "@/components/text-input";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic } from "@/lib/haptics";
import { setMarketArea, setMarketCity, useMarketArea } from "@/lib/marketplace/city";
import { useCityNames, useDeliverTo } from "@/lib/marketplace/city-names";
import { cityPickRequest } from "@/lib/marketplace/city-pick";
import { type Located, locateCity } from "@/lib/marketplace/locate";
import { type MarketCity, useMarketplaceMeta } from "@/lib/marketplace-meta";
import { deliverTo, everyCity, isComplete, onlyCity, startingArea, toggleCity, writeArea } from "@/shared/marketplace/area";
import { useThemeColors } from "@/theme/colors";

/** Lower case without accents, so "fes" finds "Fès" and "meknes" finds "Meknès". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/**
 * The cities sheet (PLAN.md 7.17), from the city button: products of one city, of several, or of all
 * of them. What is ticked is used once "Show …" is pressed. A parcel still goes to one place: the line
 * above the button says which, and Change picks another in the same sheet.
 * - `?deliver=1` (cart, checkout, a product not delivered here): only where orders go; `among` keeps
 *   the cities a product is delivered to.
 * - `?pick=1`: one city for a form (city-pick.ts).
 */
export default function CitySheet() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const meta = useMarketplaceMeta();
  const area = useMarketArea();
  const names = useCityNames();
  const setDelivery = useDeliverTo();
  const { pick: forForm, deliver, among } = useLocalSearchParams<{ pick?: string; deliver?: string; among?: string }>();
  const [request] = useState(() => (forForm ? cityPickRequest() : null));
  const [draft, setDraft] = useState(area);
  // "Change" on the delivery line: the same sheet asks for that one city, then comes back.
  const [changing, setChanging] = useState(false);
  const [query, setQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState<Located | null>(null);
  const [footerHeight, setFooterHeight] = useState(120);
  const scroll = useRef<ScrollView>(null);

  const several = !request && !deliver && !changing;
  const only = among ? among.split(".") : changing ? draft.shown : null;
  const cities = (meta.status === "ready" ? meta.meta.cities : []).filter((city) => !request?.exclude?.includes(city.id) && (!only || only.includes(city.id)));
  const needle = fold(query);
  const listed = needle ? cities.filter((city) => [city.id, ...Object.values(city.names)].some((name) => fold(name ?? "").includes(needle))) : cities;
  const current = request ? request.current : changing ? draft.city : area.city;

  const show = (next: boolean) => {
    setChanging(next);
    setQuery("");
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const pickOne = (id: string) => {
    if (id !== current) selectionHaptic();
    if (changing) {
      setDraft(deliverTo(draft, id));
      show(false);
      return;
    }
    if (request) {
      if (id !== current) request.onPick(id);
    } else if (among) setDelivery(id);
    // From the cart or the checkout, the page behind already shows it.
    else setMarketCity(id);
    router.back();
  };
  const tick = (id: string) => {
    selectionHaptic();
    setLocated(null);
    setDraft(toggleCity(draft, id));
  };
  const tickAll = () => {
    selectionHaptic();
    setLocated(null);
    setDraft(draft.shown ? everyCity(draft) : onlyCity(draft.city ?? area.city ?? cities[0]?.id ?? ""));
  };
  const locate = async () => {
    if (locating || meta.status !== "ready") return;
    setLocating(true);
    setLocated(null);
    const result = await locateCity(meta.meta.cities);
    setLocating(false);
    if (result.status !== "found") return setLocated(result);
    selectionHaptic();
    setQuery("");
    setDraft(draft.shown && draft.shown.length > 1 ? deliverTo(draft, result.cityId) : startingArea(result.cityId, meta.meta.cities));
  };

  // Every city ticked has no shop yet: say so here rather than on an empty Home.
  const shops = (id: string) => cities.find((city) => city.id === id)?.shops ?? 0;
  const nothing = several && meta.status === "ready" && draft.shown !== null && draft.shown.length > 0 && draft.shown.every((id) => shops(id) === 0);
  const ready = isComplete(draft);
  const label = !ready
    ? t("market.city.pickOne")
    : !draft.shown
      ? t("market.city.showAll")
      : draft.shown.length === 1
        ? t("market.city.showOne", { city: names.cityName(draft.shown[0]) })
        : t("market.city.showSeveral", { count: draft.shown.length });

  const title = request ? request.title : several ? t("market.city.title") : t("market.city.deliveryTitle");
  const subtitle = request ? request.subtitle : several ? t("market.city.subtitle") : changing || writeArea(area) !== area.city ? t("market.city.deliverySubtitle") : t("market.city.deliveryOnlySubtitle");
  const divider = <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />;

  // The scroll view first in the sheet (native sheets size and drag by it), with the title and the
  // search as its sticky header; then one more view at most, the footer over its end.
  return (
    <>
      <ScrollView
        ref={scroll}
        className="flex-1 bg-canvas"
        stickyHeaderIndices={[0]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: several ? footerHeight + 16 : insets.bottom + 24 }}
      >
        <View className="bg-canvas px-5 pb-3 pt-7">
          {changing && (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => show(false)} className="mb-2 flex-row items-center gap-1.5 self-start active:opacity-60">
              <SymbolView name={{ ios: "chevron.backward", android: "arrow_back" }} size={12} weight="bold" tintColor={colors.mark} style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
                {t("market.city.back")}
              </Text>
            </Pressable>
          )}
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
            {title}
          </Text>
          {subtitle ? (
            <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
              {subtitle}
            </Text>
          ) : null}
          {(!only || only.length > 8) && (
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
          )}
        </View>

        <View className="px-5">
          {meta.status === "ready" ? (
            <>
              {several && !needle && (
                <>
                  <Row icon={<LocationPin size={18} color={colors.mark} />} label={locating ? t("market.explore.locating") : t("market.city.locate")} strong role="button" onPress={() => void locate()} end={locating ? <PulseDots size={5} /> : null} />
                  {located && located.status !== "found" && (
                    <View className="mb-3 rounded-[12px] bg-surface-muted px-3.5 py-3">
                      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground">
                        {locationMessage(t, located)}
                      </Text>
                      {located.status === "denied" && located.settings && (
                        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void Linking.openSettings()} className="mt-1.5 self-start active:opacity-60">
                          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
                            {t("market.explore.openSettings")}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                  {divider}
                  <Row icon={<Tick on={!draft.shown} />} label={t("market.city.all")} note={t("market.city.allHint")} strong={!draft.shown} role="checkbox" checked={!draft.shown} onPress={tickAll} />
                  {divider}
                </>
              )}
              {listed.length === 0 ? (
                <Text maxFontSizeMultiplier={1.3} className="py-6 text-left font-sans text-[15px] text-foreground-muted">
                  {t("market.city.noMatch", { query: query.trim() })}
                </Text>
              ) : (
                <View accessibilityRole={several ? undefined : "radiogroup"}>
                  {listed.map((city, index) => {
                    const on = several ? (draft.shown?.includes(city.id) ?? false) : city.id === current;
                    return (
                      <View key={city.id}>
                        {index > 0 && divider}
                        <Row
                          icon={several ? <Tick on={on} /> : <LocationPin size={17} color={on ? colors.brand : colors.foregroundSubtle} />}
                          label={names.cityName(city.id)}
                          note={request ? undefined : shopsLabel(t, city)}
                          strong={on}
                          role={several ? "checkbox" : "radio"}
                          checked={on}
                          onPress={() => (several ? tick(city.id) : pickOne(city.id))}
                          end={!several && on ? <SymbolView name={{ ios: "checkmark", android: "check" }} size={15} weight="bold" tintColor={colors.mark} /> : null}
                        />
                      </View>
                    );
                  })}
                </View>
              )}
            </>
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
      {several && (
        <View
          collapsable={false}
          onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
          className="absolute bottom-0 end-0 start-0 bg-canvas px-5 pt-3"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View pointerEvents="none" className="absolute end-0 start-0 top-0" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
          {nothing && (
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} className="mb-2 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
              {t("market.city.noneHere")}
            </Text>
          )}
          <View className="mb-3 min-h-[24px] flex-row items-center gap-3">
            <SymbolView name={{ ios: "shippingbox", android: "local_shipping" }} size={16} tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
              {t("market.city.ordersGoTo", { city: names.cityName(draft.city) })}
            </Text>
            {(!draft.shown || draft.shown.length > 1) && (
              <Pressable accessibilityRole="button" accessibilityLabel={t("market.product.chooseThere")} hitSlop={10} onPress={() => show(true)} className="active:opacity-60">
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
                  {t("market.product.changeCity")}
                </Text>
              </Pressable>
            )}
          </View>
          <PrimaryButton
            label={label}
            disabled={!ready || meta.status !== "ready"}
            onPress={() => {
              setMarketArea(draft);
              router.back();
            }}
          />
        </View>
      )}
    </>
  );
}

const shopsLabel = (t: TFunction, { shops = 0 }: MarketCity) =>
  shops === 0 ? t("market.city.noShops") : shops === 1 ? t("market.city.shopsOne") : t("market.city.shopsMany", { count: shops });

function Row({
  icon,
  label,
  note,
  strong,
  role,
  checked,
  onPress,
  end,
}: {
  icon: React.ReactNode;
  label: string;
  note?: string;
  strong: boolean;
  role: "button" | "checkbox" | "radio";
  checked?: boolean;
  onPress: () => void;
  end?: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === "checkbox" ? { checked } : role === "radio" ? { selected: checked } : undefined}
      accessibilityLabel={note ? `${label}, ${note}` : label}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View className="min-h-[52px] flex-row items-center gap-3 py-2" style={{ opacity: pressed ? 0.6 : 1 }}>
          <View className="w-[22px] items-center">{icon}</View>
          <Text maxFontSizeMultiplier={1.3} className={`flex-1 text-left text-[16px] ${strong ? "font-sans-semibold text-heading" : "font-sans text-foreground"}`}>
            {label}
          </Text>
          {note ? (
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
              {note}
            </Text>
          ) : null}
          {end}
        </View>
      )}
    </Pressable>
  );
}

/** A tick box, square so it reads as "choose several". */
function Tick({ on }: { on: boolean }) {
  const colors = useThemeColors();
  return (
    <View
      className="h-[22px] w-[22px] items-center justify-center rounded-[6px]"
      style={{ borderWidth: on ? 0 : 1.5, borderColor: colors.foregroundSubtle, backgroundColor: on ? colors.brand : "transparent" }}
    >
      {on && <SymbolView name={{ ios: "checkmark", android: "check" }} size={12} weight="bold" tintColor={colors.onBrand} />}
    </View>
  );
}
