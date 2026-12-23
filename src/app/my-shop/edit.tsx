import { type Href, router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextField } from "@/components/auth/text-field";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { LocationPin } from "@/components/market/location-pin";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { pickCity } from "@/lib/marketplace/city-pick";
import { sendShop, useMyShop } from "@/lib/marketplace/my-shop";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import {
  checkShopForm,
  type DeliveryZone,
  formatMoroccanPhone,
  fromMad,
  isMarketLocale,
  type MarketLocale,
  pickLocalized,
  RETURN_WINDOW_DAYS,
  SHOP_BIO_MAX,
  SHOP_NAME_MAX,
  type ShopFormField,
  toMad,
} from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/** A delivery city as typed: amounts stay text (in MAD) until the form is sent. */
type ZoneDraft = { cityId: string; fee: string; freeOver: string; etaDays: number | null };

/** "20", "20,5", "20.50" → centimes; "" → null; anything else → NaN (refused by the check). */
function parseMad(text: string): number | null {
  const value = text.trim().replace(/\s/g, "").replace(",", ".");
  if (value === "") return null;
  return /^\d+(\.\d{1,2})?$/.test(value) ? fromMad(Number(value)) : Number.NaN;
}
const madText = (centimes: number | null) => (centimes === null ? "" : String(toMad(centimes)).replace(".", ","));
/** "+212612345678" → "06 12 34 56 78", the way Moroccans read a number. */
const localPhone = (e164: string | null) => (e164 ? formatMoroccanPhone(e164) : "");

/**
 * Open your shop / Edit your shop (PLAN.md 7.2): the shop's name, city and story, how to reach it,
 * where it delivers and for how much, and Neem's return policy to accept. Sending opens My shop at
 * once; the save runs in the background (rule 6). The same checks run here and on the server.
 */
export default function EditShop() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  const api = useApi();
  const meta = useMarketplaceMeta();
  const { shop } = useMyShop();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  // Read once: the form starts from the shop as it was when opened.
  const [existing] = useState(() => (shop.status === "ready" ? shop.shop : null));
  const editing = existing !== null;

  const [name, setName] = useState(existing?.name ?? "");
  const [cityId, setCityId] = useState(existing?.cityId ?? "");
  // The bio is kept per language; editing starts from the closest one there is.
  const [bio, setBio] = useState(existing ? pickLocalized(existing.bio, locale) : "");
  const [phone, setPhone] = useState(localPhone(existing?.phone ?? null));
  const [sameWhatsapp, setSameWhatsapp] = useState(!existing || !existing.whatsapp || existing.whatsapp === existing.phone);
  const [whatsapp, setWhatsapp] = useState(existing && existing.whatsapp !== existing.phone ? localPhone(existing.whatsapp) : "");
  const [instagram, setInstagram] = useState(existing?.instagram ? `@${existing.instagram}` : "");
  const [zones, setZones] = useState<ZoneDraft[]>(
    () => existing?.zones.map((zone) => ({ cityId: zone.cityId, fee: madText(zone.fee), freeOver: madText(zone.freeOver), etaDays: zone.etaDays })) ?? [],
  );
  const [accepted, setAccepted] = useState(existing?.returnPolicyAccepted ?? false);
  // Errors show once the owner has tried to send, then follow their typing.
  const [tried, setTried] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const sectionAt = useRef<Partial<Record<"shop" | "contact" | "delivery" | "returns", number>>>({});

  const cities = meta.status === "ready" ? meta.meta.cities : [];
  const cityName = (id: string) => {
    const names = cities.find((city) => city.id === id)?.names;
    return names ? pickLocalized(names, locale) : id;
  };

  const zoneValues: DeliveryZone[] = zones.map((zone) => ({ cityId: zone.cityId, fee: parseMad(zone.fee) ?? Number.NaN, freeOver: parseMad(zone.freeOver), etaDays: zone.etaDays }));
  const { problems, clean } = checkShopForm(
    { name, cityId, phone, whatsapp: sameWhatsapp ? null : whatsapp, instagram, bio, zones: zoneValues, returnPolicyAccepted: accepted },
    new Set(cities.map((city) => city.id)),
  );
  const shown = (field: ShopFormField) => (tried ? problems[field] : undefined);

  const chooseShopCity = () =>
    pickCity({
      title: t("market.myShop.cityPickTitle"),
      current: cityId || null,
      onPick: (id) => {
        setCityId(id);
        // The shop's own city is where most shops deliver first.
        setZones((current) => (current.length === 0 ? [{ cityId: id, fee: "", freeOver: "", etaDays: null }] : current));
      },
    });
  const addZone = () =>
    pickCity({
      title: t("market.myShop.addCityTitle"),
      subtitle: t("market.myShop.addCitySubtitle"),
      current: null,
      exclude: zones.map((zone) => zone.cityId),
      onPick: (id) => setZones((current) => [...current, { cityId: id, fee: "", freeOver: "", etaDays: null }]),
    });
  const updateZone = (id: string, change: Partial<ZoneDraft>) => setZones((current) => current.map((zone) => (zone.cityId === id ? { ...zone, ...change } : zone)));
  const removeZone = (id: string) => setZones((current) => current.filter((zone) => zone.cityId !== id));

  const back = () => (router.canGoBack() ? router.back() : router.replace("/my-shop" as Href));

  const submit = () => {
    setTried(true);
    if (!clean) {
      // Brings the first section to fix into view.
      const section =
        problems.name || problems.city || problems.bio ? "shop" : problems.phone || problems.whatsapp || problems.instagram ? "contact" : problems.zones ? "delivery" : "returns";
      scrollRef.current?.scrollTo({ y: Math.max(0, (sectionAt.current[section] ?? 0) - 12), animated: true });
      return;
    }
    sendShop(api, clean, locale);
    if (editing && router.canGoBack()) router.back();
    else router.replace("/my-shop" as Href);
  };

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      <View className="flex-row items-center px-6" style={{ paddingTop: insets.top + 12 }}>
        <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={t("market.myShop.back")} size={44} onPress={back} directional />
      </View>

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          contentContainerClassName="px-5"
          contentContainerStyle={{ paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={motion.rise(40, 18)}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mt-5 px-1 text-left font-display text-[34px] leading-[42px] text-heading">
              {editing ? t("market.myShop.editTitle") : t("market.myShop.openTitle")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
              {editing ? t("market.myShop.editSubtitle") : t("market.myShop.openSubtitle")}
            </Text>
          </Animated.View>

          <Animated.View entering={motion.rise(120)} onLayout={(event) => (sectionAt.current.shop = event.nativeEvent.layout.y)}>
            <Section title={t("market.myShop.sectionShop")}>
              <TextField
                label={t("market.myShop.name")}
                icon={{ ios: "storefront", android: "storefront" }}
                value={name}
                onChangeText={setName}
                placeholder={t("market.myShop.namePlaceholder")}
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={SHOP_NAME_MAX + 10}
              />
              {shown("name") && <FieldError text={t("market.myShop.nameError")} />}

              <Text className="mt-4 font-sans-medium text-label-lg text-foreground">{t("market.myShop.city")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t("market.myShop.city")}: ${cityId ? cityName(cityId) : t("market.myShop.cityPlaceholder")}`}
                onPress={chooseShopCity}
                className="mt-2 h-[50px] flex-row items-center gap-3 rounded-2xl border border-input/80 bg-surface/70 px-4 dark:bg-surface/50"
              >
                {({ pressed }) => (
                  <>
                    <LocationPin size={18} color={colors.foregroundMuted} />
                    <Text
                      maxFontSizeMultiplier={1.2}
                      className={`flex-1 text-left font-sans text-body-lg ${cityId ? "text-foreground" : "text-foreground-muted"}`}
                      style={{ opacity: pressed ? 0.6 : 1 }}
                    >
                      {cityId ? cityName(cityId) : t("market.myShop.cityPlaceholder")}
                    </Text>
                    <SymbolView name={{ ios: "chevron.down", android: "expand_more" }} size={13} weight="semibold" tintColor={colors.foregroundMuted} />
                  </>
                )}
              </Pressable>
              {shown("city") && <FieldError text={t("market.myShop.cityError")} />}

              <Text className="mt-4 font-sans-medium text-label-lg text-foreground">{t("market.myShop.bio")}</Text>
              <TextInput
                accessibilityLabel={t("market.myShop.bio")}
                value={bio}
                onChangeText={setBio}
                placeholder={t("market.myShop.bioPlaceholder")}
                placeholderTextColor={colors.foregroundMuted}
                multiline
                maxLength={SHOP_BIO_MAX + 20}
                className="mt-2 min-h-[92px] rounded-2xl border border-input/80 bg-surface/70 px-4 py-3 font-sans text-body-lg text-foreground dark:bg-surface/50"
                style={{ textAlign: "auto", textAlignVertical: "top" }}
              />
              {shown("bio") && <FieldError text={t("market.myShop.bioError")} />}
            </Section>
          </Animated.View>

          <Animated.View entering={motion.rise(180)} onLayout={(event) => (sectionAt.current.contact = event.nativeEvent.layout.y)}>
            <Section title={t("market.myShop.sectionContact")}>
              <TextField
                label={t("market.myShop.phone")}
                icon={{ ios: "phone", android: "call" }}
                value={phone}
                onChangeText={setPhone}
                placeholder="06 12 34 56 78"
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                maxLength={20}
              />
              {shown("phone") ? <FieldError text={t("market.myShop.phoneError")} /> : <FieldHint text={t("market.myShop.phoneHint")} />}

              <View className="mt-4 flex-row items-center gap-3">
                <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[15px] text-foreground">
                  {t("market.myShop.sameWhatsapp")}
                </Text>
                <Switch
                  accessibilityLabel={t("market.myShop.sameWhatsapp")}
                  value={sameWhatsapp}
                  onValueChange={(value) => {
                    selectionHaptic();
                    setSameWhatsapp(value);
                  }}
                  trackColor={{ true: colors.brand }}
                />
              </View>
              {!sameWhatsapp && (
                <View className="mt-3">
                  <TextField
                    label={t("market.myShop.whatsappNumber")}
                    icon={{ ios: "message", android: "chat" }}
                    value={whatsapp}
                    onChangeText={setWhatsapp}
                    placeholder="06 12 34 56 78"
                    keyboardType="phone-pad"
                    maxLength={20}
                  />
                  {shown("whatsapp") && <FieldError text={t("market.myShop.phoneError")} />}
                </View>
              )}

              <View className="mt-4">
                <TextField
                  label={t("market.myShop.instagramOptional")}
                  icon={{ ios: "camera", android: "photo_camera" }}
                  value={instagram}
                  onChangeText={setInstagram}
                  placeholder="@yourshop"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={80}
                />
              </View>
              {shown("instagram") && <FieldError text={t("market.myShop.instagramError")} />}
            </Section>
          </Animated.View>

          <Animated.View entering={motion.rise(240)} onLayout={(event) => (sectionAt.current.delivery = event.nativeEvent.layout.y)}>
            <Section title={t("market.myShop.sectionDelivery")}>
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
                {t("market.myShop.deliveryIntro")}
              </Text>
              {zones.map((zone) => (
                <View key={zone.cityId} className="mt-4">
                  <View className="flex-row items-center gap-2">
                    <LocationPin size={16} color={colors.mark} />
                    <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-semibold text-[15px] text-heading">
                      {cityName(zone.cityId)}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("market.myShop.removeCity", { city: cityName(zone.cityId) })}
                      hitSlop={10}
                      onPress={() => removeZone(zone.cityId)}
                      className="h-8 w-8 items-center justify-center rounded-full active:opacity-60"
                    >
                      <SymbolView name={{ ios: "xmark", android: "close" }} size={12} weight="bold" tintColor={colors.foregroundMuted} />
                    </Pressable>
                  </View>
                  <View className="mt-2 flex-row gap-2.5">
                    <AmountField label={t("market.myShop.fee")} value={zone.fee} onChange={(fee) => updateZone(zone.cityId, { fee })} placeholder="20" />
                    <AmountField
                      label={t("market.myShop.freeOver")}
                      value={zone.freeOver}
                      onChange={(freeOver) => updateZone(zone.cityId, { freeOver })}
                      placeholder={t("market.myShop.optional")}
                    />
                  </View>
                </View>
              ))}
              {shown("zones") && <FieldError text={problems.zones === "missing" ? t("market.myShop.zonesMissing") : t("market.myShop.zonesFee")} />}
              <Pressable
                accessibilityRole="button"
                onPress={addZone}
                disabled={meta.status !== "ready"}
                className="mt-4 h-11 flex-row items-center justify-center gap-2 rounded-full border border-dashed active:opacity-60"
                style={{ borderColor: colors.searchFieldEdge }}
              >
                <SymbolView name={{ ios: "plus", android: "add" }} size={14} weight="semibold" tintColor={colors.brand} />
                <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[15px] text-brand">
                  {t("market.myShop.addCity")}
                </Text>
              </Pressable>
            </Section>
          </Animated.View>

          <Animated.View entering={motion.rise(300)} onLayout={(event) => (sectionAt.current.returns = event.nativeEvent.layout.y)}>
            <Section title={t("market.myShop.sectionReturns")}>
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
                {t("market.myShop.returnsIntro")}
              </Text>
              <Point icon={{ ios: "shippingbox", android: "package_2" }} text={t("market.myShop.returnsPoint1", { days: RETURN_WINDOW_DAYS })} />
              <Point icon={{ ios: "clock", android: "schedule" }} text={t("market.myShop.returnsPoint2")} />
              <Point icon={{ ios: "arrow.uturn.backward", android: "undo" }} text={t("market.myShop.returnsPoint3")} />
              <View className="my-4" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: accepted }}
                onPress={() => {
                  selectionHaptic();
                  setAccepted((value) => !value);
                }}
                className="flex-row items-center gap-3 active:opacity-70"
              >
                <View
                  className="h-6 w-6 items-center justify-center rounded-[7px] border"
                  style={accepted ? { backgroundColor: colors.brand, borderColor: colors.brand } : { borderColor: colors.foregroundMuted }}
                >
                  {accepted && <SymbolView name={{ ios: "checkmark", android: "check" }} size={13} weight="bold" tintColor="#FFFFFF" />}
                </View>
                <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[15px] text-heading">
                  {t("market.myShop.acceptReturns")}
                </Text>
              </Pressable>
              {shown("returnPolicy") && <FieldError text={t("market.myShop.returnsError")} />}
            </Section>
          </Animated.View>
        </ScrollView>

        <View className="px-5 pt-3" style={{ paddingBottom: insets.bottom + 10, backgroundColor: `${colors.canvas}E6` }}>
          <View pointerEvents="none" className="absolute start-0 end-0 top-0" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
          {tried && !clean && (
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mb-2 text-center font-sans-medium text-[13px]" style={{ color: colors.danger }}>
              {t("market.myShop.fixFields")}
            </Text>
          )}
          <PrimaryButton
            label={editing ? t("market.myShop.save") : t("market.myShop.send")}
            icon={editing ? { ios: "checkmark", android: "check" } : { ios: "paperplane", android: "send" }}
            disabled={meta.status !== "ready"}
            onPress={submit}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function AmountField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
  const colors = useThemeColors();
  return (
    <View className="flex-1 gap-1.5">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.foregroundSubtle}
        keyboardType="decimal-pad"
        maxLength={9}
        className="h-[46px] rounded-2xl border border-input/80 bg-surface/70 px-3.5 font-sans text-body-lg text-foreground dark:bg-surface/50"
        style={{ textAlign: "auto" }}
      />
    </View>
  );
}

function Point({ icon, text }: { icon: SymbolViewProps["name"]; text: string }) {
  const colors = useThemeColors();
  return (
    <View className="mt-3 flex-row gap-3">
      <SymbolView name={icon} size={16} tintColor={colors.mark} style={{ marginTop: 2 }} />
      <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
        {text}
      </Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mt-6">
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mb-2.5 px-1 text-left font-display text-[20px] text-heading">
        {title}
      </Text>
      <GlassSurface radius={24} className="p-4">
        {children}
      </GlassSurface>
    </View>
  );
}

function FieldError({ text }: { text: string }) {
  const colors = useThemeColors();
  return (
    <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans-medium text-[13px]" style={{ color: colors.danger }}>
      {text}
    </Text>
  );
}

function FieldHint({ text }: { text: string }) {
  return (
    <Text maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans text-[13px] text-foreground-muted">
      {text}
    </Text>
  );
}
