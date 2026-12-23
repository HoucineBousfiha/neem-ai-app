import { type Href, router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextField } from "@/components/auth/text-field";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { LocationPin } from "@/components/market/location-pin";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { useCartLines, usePricedCart } from "@/lib/marketplace/cart";
import { useMarketCity } from "@/lib/marketplace/city";
import { placeOrder, savedContact } from "@/lib/marketplace/checkout";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { formatMad, isMarketLocale, type MarketLocale, normalizeMoroccanPhone, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * Checkout (PLAN.md 7.2): who to call, where to deliver, then one tap places one order per shop.
 * No account needed; the details are kept on the device for next time. Each shop calls the buyer
 * to confirm before sending, and the buyer pays cash on delivery. Place order opens the confirmation
 * at once, which shows the wait (rule 6).
 */
export default function Checkout() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  const api = useApi();
  const lines = useCartLines();
  const priced = usePricedCart();
  const city = useMarketCity();
  const meta = useMarketplaceMeta();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const cityNames = meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined;
  const cityName = cityNames ? pickLocalized(cityNames, locale) : "";

  const [saved] = useState(savedContact);
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ? formatLocal(saved.phone) : "");
  const [address, setAddress] = useState(saved?.address ?? "");
  const [note, setNote] = useState("");
  // Errors show once the buyer has tried to place the order, then follow their typing.
  const [tried, setTried] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const deliveryAt = useRef(0);

  const nameError = name.trim().length < 2 ? t("market.checkout.nameError") : null;
  const phoneError = normalizeMoroccanPhone(phone) ? null : t("market.checkout.phoneError");
  const addressError = address.trim().length < 5 ? t("market.checkout.addressError") : null;
  const valid = !nameError && !phoneError && !addressError;

  const cart = priced.status === "ready" ? priced.cart : null;
  const canPlace = cart !== null && cart.orderable;

  const back = () => (router.canGoBack() ? router.back() : router.replace("/cart" as Href));

  const submit = () => {
    setTried(true);
    if (!valid) {
      // Brings the first field to fix into view.
      scrollRef.current?.scrollTo({ y: nameError || phoneError ? 0 : deliveryAt.current, animated: true });
      return;
    }
    if (!canPlace) return;
    const requestId = placeOrder(api, {
      lines,
      city,
      name: name.trim(),
      phone: normalizeMoroccanPhone(phone)!,
      address: address.trim(),
      note: note.trim(),
      locale,
    });
    router.replace({ pathname: "/order-placed", params: { request: requestId } } as unknown as Href);
  };

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      <View className="flex-row items-center px-6" style={{ paddingTop: insets.top + 12 }}>
        <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={t("market.product.back")} size={44} onPress={back} directional />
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
              {t("market.checkout.title")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
              {t("market.checkout.subtitle")}
            </Text>
          </Animated.View>

          <Animated.View entering={motion.rise(120)}>
            <Section title={t("market.checkout.contact")}>
              <TextField
                label={t("market.checkout.name")}
                icon={{ ios: "person", android: "person" }}
                value={name}
                onChangeText={setName}
                autoComplete="name"
                textContentType="name"
                autoCapitalize="words"
                returnKeyType="next"
                maxLength={80}
              />
              {tried && nameError && <FieldError text={nameError} />}
              <View className="mt-4">
                <TextField
                  label={t("market.checkout.phone")}
                  icon={{ ios: "phone", android: "call" }}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="06 12 34 56 78"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  maxLength={20}
                />
              </View>
              {tried && phoneError ? <FieldError text={phoneError} /> : <FieldHint text={t("market.checkout.phoneHint")} />}
            </Section>
          </Animated.View>

          <Animated.View entering={motion.rise(200)} onLayout={(event) => (deliveryAt.current = event.nativeEvent.layout.y)}>
            <Section title={t("market.checkout.delivery")}>
              <Text className="font-sans-medium text-label-lg text-foreground">{t("market.checkout.city")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t("market.checkout.city")}: ${cityName}`}
                accessibilityHint={t("market.shopPage.changeCity")}
                onPress={() => router.push("/city" as Href)}
                className="mt-2 h-[50px] flex-row items-center gap-3 rounded-2xl border border-input/80 bg-surface/70 px-4 dark:bg-surface/50"
              >
                {({ pressed }) => (
                  <>
                    <LocationPin size={18} color={colors.foregroundMuted} />
                    <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-body-lg text-foreground" style={{ opacity: pressed ? 0.6 : 1 }}>
                      {cityName}
                    </Text>
                    <SymbolView name={{ ios: "chevron.down", android: "expand_more" }} size={13} weight="semibold" tintColor={colors.foregroundMuted} />
                  </>
                )}
              </Pressable>
              <View className="mt-4">
                <TextField
                  label={t("market.checkout.address")}
                  icon={{ ios: "house", android: "home" }}
                  value={address}
                  onChangeText={setAddress}
                  placeholder={t("market.checkout.addressPlaceholder")}
                  autoComplete="street-address"
                  textContentType="fullStreetAddress"
                  maxLength={300}
                />
              </View>
              {tried && addressError && <FieldError text={addressError} />}
              <View className="mt-4">
                <TextField
                  label={t("market.checkout.note")}
                  icon={{ ios: "text.bubble", android: "chat" }}
                  value={note}
                  onChangeText={setNote}
                  placeholder={t("market.checkout.notePlaceholder")}
                  maxLength={300}
                />
              </View>
            </Section>
          </Animated.View>

          <Animated.View entering={motion.rise(260)} className="mt-4 flex-row gap-2.5 px-2">
            <SymbolView name={{ ios: "phone.arrow.down.left", android: "phone_callback" }} size={16} tintColor={colors.mark} style={{ marginTop: 2 }} />
            <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
              {t("market.checkout.callNote")}
            </Text>
          </Animated.View>

          <Animated.View entering={motion.rise(320)}>
            <Section title={t("market.checkout.orders")}>
              {priced.status === "empty" || priced.status === "error" ? (
                <Pressable accessibilityRole="button" onPress={priced.status === "error" ? priced.retry : back} className="flex-row items-center gap-2">
                  <SymbolView name={{ ios: "exclamationmark.circle", android: "error" }} size={15} tintColor={colors.danger} />
                  <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-medium text-[14px]" style={{ color: colors.danger }}>
                    {priced.status === "error" ? t("market.checkout.pricesFailed") : t("market.checkout.emptyCart")}
                  </Text>
                </Pressable>
              ) : cart === null ? (
                <SkeletonGroup label={t("market.cart.updating")} className="gap-3">
                  <Skeleton height={16} width="70%" />
                  <Skeleton height={16} width="55%" />
                </SkeletonGroup>
              ) : (
                <>
                  {cart.shops.map((shop, index) => (
                    <View key={shop.shop.slug}>
                      {index > 0 && <View className="my-3 h-px" style={{ backgroundColor: colors.searchFieldEdge }} />}
                      <View className="flex-row items-start justify-between gap-3">
                        <View className="flex-1">
                          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
                            {shop.shop.name}
                          </Text>
                          <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                            {t(shop.lines.reduce((total, line) => total + line.quantity, 0) === 1 ? "market.cart.itemsOne" : "market.cart.itemsMany", {
                              count: shop.lines.reduce((total, line) => total + line.quantity, 0),
                            })}
                            {" · "}
                            {shop.delivery.delivers
                              ? shop.delivery.free
                                ? t("market.checkout.deliveryFree")
                                : t("market.checkout.deliveryFee", { fee: formatMad(shop.delivery.fee, locale) })
                              : t("market.product.noDelivery", { city: cityName })}
                          </Text>
                        </View>
                        <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[15px] text-heading">
                          {formatMad(shop.total, locale)}
                        </Text>
                      </View>
                    </View>
                  ))}
                  <View className="my-3 h-px" style={{ backgroundColor: colors.searchFieldEdge }} />
                  <View className="flex-row items-center gap-2">
                    <SymbolView name={{ ios: "banknote", android: "payments" }} size={16} tintColor={colors.mark} />
                    <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[14px] text-foreground">
                      {t("market.checkout.payment")}
                    </Text>
                  </View>
                  {!cart.orderable && (
                    <Pressable accessibilityRole="button" onPress={back} className="mt-3 flex-row items-center gap-2">
                      <SymbolView name={{ ios: "exclamationmark.circle", android: "error" }} size={15} tintColor={colors.danger} />
                      <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-medium text-[14px]" style={{ color: colors.danger }}>
                        {t("market.checkout.fixCart")}
                      </Text>
                    </Pressable>
                  )}
                </>
              )}
            </Section>
          </Animated.View>
        </ScrollView>

        <View className="border-t px-5 pt-3" style={{ paddingBottom: insets.bottom + 10, borderColor: colors.searchFieldEdge, backgroundColor: `${colors.canvas}E6` }}>
          <View className="mb-3 flex-row items-end justify-between px-1">
            <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[16px] text-heading">
              {t("market.cart.total")}
            </Text>
            {cart || priced.status === "empty" || priced.status === "error" ? (
              <Text maxFontSizeMultiplier={1.15} className="font-display text-[24px] leading-[30px] text-heading">
                {cart ? formatMad(cart.grandTotal, locale) : "—"}
              </Text>
            ) : (
              <Skeleton width={110} height={24} />
            )}
          </View>
          <PrimaryButton label={t("market.checkout.place")} icon={{ ios: "checkmark", android: "check" }} disabled={!canPlace} onPress={submit} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** "+212612345678" → "0612345678", as the buyer typed it. */
function formatLocal(e164: string) {
  return e164.startsWith("+212") ? `0${e164.slice(4)}` : e164;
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
