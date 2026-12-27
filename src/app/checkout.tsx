import { type Href, router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Image } from "@/components/app-image";
import { TextField } from "@/components/auth/text-field";
import { GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { LocationPin } from "@/components/market/location-pin";
import { HeaderBack, PageHeader } from "@/components/page/page-header";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { imageKitUrl } from "@/lib/imagekit";
import { type LocalLine, useCartLines, usePricedCart } from "@/lib/marketplace/cart";
import { useMarketCity } from "@/lib/marketplace/city";
import { openDeliveryCity } from "@/lib/marketplace/city-names";
import { placeOrder, savedContact } from "@/lib/marketplace/checkout";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { formatMad, formatMoroccanPhone, isMarketLocale, type MarketLocale, normalizeMoroccanPhone, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

const PHOTO = 60;

/**
 * Checkout (PLAN.md 7.2): one page, one tap. Who and where show as a line to check (kept on the
 * device from the last order), then what is being ordered from each shop and how it is paid. No account needed. Each shop calls the buyer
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
  // Known already: one line to check, and Change opens the fields. The first order fills them in.
  const [editing, setEditing] = useState(!saved?.name || !saved.phone || !saved.address);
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
      setEditing(true);
      // Brings the first field to fix into view.
      scrollRef.current?.scrollTo({ y: nameError || phoneError ? 0 : deliveryAt.current, animated: true });
      return;
    }
    if (!canPlace) return;
    const requestId = placeOrder(api, {
      lines,
      total: cart.grandTotal,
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
      <PageHeader title={t("market.checkout.title")} start={<HeaderBack label={t("market.product.back")} onPress={back} />} />

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          contentContainerClassName="px-4"
          contentContainerStyle={{ paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          {editing ? (
            <>
          <Animated.View entering={motion.rise(40)}>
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

          <Animated.View entering={motion.rise(90)} onLayout={(event) => (deliveryAt.current = event.nativeEvent.layout.y)}>
            <Section title={t("market.checkout.delivery")}>
              <Text className="text-left font-sans-medium text-label-lg text-foreground">{t("market.checkout.city")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t("market.checkout.city")}: ${cityName}`}
                accessibilityHint={t("market.shopPage.changeCity")}
                onPress={() => openDeliveryCity()}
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
            </Section>
          </Animated.View>

            </>
          ) : (
            <Animated.View entering={motion.rise(40)} className="mt-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${phone}, ${address}, ${cityName}`}
                accessibilityHint={t("market.checkout.change")}
                onPress={() => setEditing(true)}
                className="active:opacity-70"
              >
                <GlassSurface radius={16} className="flex-row items-center gap-3 p-4">
                  <LocationPin size={20} color={colors.mark} />
                  <View className="flex-1">
                    <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
                      {name} · {formatMoroccanPhone(normalizeMoroccanPhone(phone) ?? phone)}
                    </Text>
                    <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[14px] leading-[19px] text-foreground-muted">
                      {address}, {cityName}
                    </Text>
                  </View>
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
                    {t("market.checkout.change")}
                  </Text>
                </GlassSurface>
              </Pressable>
            </Animated.View>
          )}

          <Animated.View entering={motion.rise(130)}>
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
                        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
                          {formatMad(shop.total, locale)}
                        </Text>
                      </View>
                      <View className="mt-3 flex-row flex-wrap gap-2">
                        {shop.lines.map((line) => (
                          <LinePhoto key={line.offerVariantId} line={line} />
                        ))}
                      </View>
                    </View>
                  ))}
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

          <Animated.View entering={motion.rise(180)}>
            <Section title={t("market.checkout.paymentTitle")}>
              <View className="flex-row items-center gap-3">
                <SymbolView name={{ ios: "banknote", android: "payments" }} size={20} tintColor={colors.mark} />
                <View className="flex-1">
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
                    {t("market.checkout.payment")}
                  </Text>
                  <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                    {t("market.checkout.paymentBody")}
                  </Text>
                </View>
              </View>
            </Section>
            <View className="mt-5">
              <TextField
                label={t("market.checkout.note")}
                icon={{ ios: "text.bubble", android: "chat" }}
                value={note}
                onChangeText={setNote}
                placeholder={t("market.checkout.notePlaceholder")}
                maxLength={300}
              />
            </View>
          </Animated.View>

          <Animated.View entering={motion.rise(220)} className="mt-4 flex-row gap-2.5 px-2">
            <SymbolView name={{ ios: "phone.arrow.down.left", android: "phone_callback" }} size={16} tintColor={colors.mark} style={{ marginTop: 2 }} />
            <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
              {t("market.checkout.callNote")}
            </Text>
          </Animated.View>

        </ScrollView>

        <View className="bg-canvas px-4 pt-3" style={{ paddingBottom: insets.bottom + 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
          <View className="mb-3 flex-row items-end justify-between px-1">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
              {t("market.cart.total")}
            </Text>
            {cart || priced.status === "empty" || priced.status === "error" ? (
              <Text maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
                {cart ? formatMad(cart.grandTotal, locale) : "—"}
              </Text>
            ) : (
              <Skeleton width={110} height={24} />
            )}
          </View>
          <PrimaryButton label={t("market.checkout.place")} disabled={!canPlace} onPress={submit} />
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
    <View className="mt-5">
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mb-2 px-1 text-left font-sans-semibold text-[16px] text-heading">
        {title}
      </Text>
      <GlassSurface radius={16} className="p-4">
        {children}
      </GlassSurface>
    </View>
  );
}

/** What was chosen, as a photo with how many: enough to recognise the order at a glance. */
function LinePhoto({ line }: { line: LocalLine }) {
  const colors = useThemeColors();
  return (
    <View accessible accessibilityLabel={`${line.quantity} × ${line.product.name}, ${line.variantLabel}`}>
      <View className="items-center justify-center overflow-hidden rounded-[10px]" style={{ width: PHOTO, height: PHOTO, backgroundColor: colors.stage }}>
        {line.product.imagePath ? (
          <Image source={{ uri: imageKitUrl(line.product.imagePath, { width: PHOTO }) }} style={{ width: PHOTO, height: PHOTO }} contentFit="cover" accessible={false} />
        ) : (
          <SymbolView name={categoryIcon(line.product.icon)} size={24} weight="light" tintColor={colors.mark} />
        )}
      </View>
      <View className="absolute bottom-1 end-1 min-w-[22px] items-center rounded-full bg-surface px-1.5 py-0.5">
        <Text maxFontSizeMultiplier={1} className="text-center font-sans-semibold text-[11px] text-heading">
          ×{line.quantity}
        </Text>
      </View>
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
