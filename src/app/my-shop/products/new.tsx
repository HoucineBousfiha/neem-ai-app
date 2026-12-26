import * as ImagePicker from "expo-image-picker";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Linking, Pressable, Text, useWindowDimensions, View } from "react-native";

import { Image } from "@/components/app-image";
import { StepFlow } from "@/components/flow/step-flow";
import { GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { FieldError, type PriceLineDraft, PriceLineFields } from "@/components/market/listing-parts";
import { MatchesFound, ProductPreview, ReadingNote, ReadingPhotos, ToConfirm } from "@/components/market/product-draft-parts";
import { SecondaryButton } from "@/components/simulation-flow/parts";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { selectionHaptic } from "@/lib/haptics";
import { sendNewProduct, useCatalogMatches } from "@/lib/marketplace/my-products";
import { usePhotoReading } from "@/lib/marketplace/product-draft";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { PROFILE_CONCERNS } from "@/lib/skin-concerns";
import {
  applyDraft,
  BENEFIT_MAX,
  BRAND_NAME_MAX,
  checkNewProductForm,
  confirmDraft,
  type DraftField,
  type DraftValues,
  editDraft,
  INGREDIENTS_MAX,
  isMarketLocale,
  type MarketLocale,
  MAX_BENEFITS,
  MAX_PRODUCT_PHOTOS,
  MAX_VARIANTS,
  newDraftForm,
  type NewProductField,
  OFFER_NOTE_MAX,
  parseMadText,
  parseStockText,
  pickLocalized,
  PRODUCT_DESCRIPTION_MAX,
  PRODUCT_NAME_MAX,
  USAGE_MAX,
  VARIANT_LABEL_MAX,
} from "@/shared/marketplace";
import { TextInput } from "@/components/text-input";
import { useThemeColors } from "@/theme/colors";

const STEPS = ["photos", "product", "details", "care", "sizes", "review"] as const;
type Step = (typeof STEPS)[number];
const STEP_FIELDS: Record<Step, NewProductField[]> = {
  photos: ["photos"],
  product: ["brand", "name", "category"],
  details: ["description", "ingredients"],
  care: ["benefits", "usage"],
  sizes: ["variants"],
  review: ["note"],
};

/** What Neem filled in and the seller still has to confirm, by step. */
const STEP_CHECKS: Partial<Record<Step, DraftField[]>> = { product: ["brand", "name", "category"], details: ["description", "ingredients"], care: ["benefits", "concerns", "usage"] };

type SizeDraft = PriceLineDraft & { key: number; label: string };

const inputClass = "rounded-2xl border border-input/80 bg-surface/70 px-4 text-left font-sans text-body-lg text-foreground dark:bg-surface/50";

/**
 * A new product (seller listing and the AI Product Studio, PLAN.md 7.2 and 7.6), in six steps over the
 * whole screen: photos, what it is, the label's details, what it does, sizes with the shop's price and
 * stock, then the page as buyers will see it. Neem reads the photos while the seller goes on: a product
 * the catalog has is offered instead, else the steps are filled in, and whatever is uncertain must be
 * confirmed. Without an answer the seller fills them in. Neem reviews the product before buyers see it.
 * Sending goes back to My products at once and runs in the background (rule 6).
 */
export default function NewProduct() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const meta = useMarketplaceMeta();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const params = useLocalSearchParams<{ name?: string }>();

  const [stepIndex, setStepIndex] = useState(0);
  const step = STEPS[stepIndex]!;
  const [tried, setTried] = useState<ReadonlySet<Step>>(new Set());
  const [photos, setPhotos] = useState<ProductPhoto[]>([]);
  // The seller's own choice of main photo is kept, whatever order Neem suggests.
  const [ownOrder, setOwnOrder] = useState(false);
  const [form, setForm] = useState(() => newDraftForm(params.name));
  const { values } = form;
  const edit = (field: DraftField, change: Partial<DraftValues>) => setForm((current) => editDraft(current, field, change));
  const [sizes, setSizes] = useState<SizeDraft[]>([{ key: 0, label: "", price: "", compareAtPrice: "", stock: "" }]);
  const [note, setNote] = useState("");
  const [isNew, setIsNew] = useState(false);

  const { reading, read, byHand } = usePhotoReading(locale, ({ draft }, from) => {
    setForm((current) => applyDraft(current, draft));
    setIsNew(false);
    if (draft.sizes.length > 0) {
      setSizes((current) => (current.every((size) => !size.label && !size.price) ? draft.sizes.map((label, key) => ({ key, label, price: "", compareAtPrice: "", stock: "" })) : current));
    }
    if (ownOrder) return;
    const best = draft.photoOrder.map((index) => from[index]!.uri);
    setPhotos((current) => (current.every((photo) => best.includes(photo.uri)) ? [...current].sort((a, b) => best.indexOf(a.uri) - best.indexOf(b.uri)) : current));
  });
  const matches = step === "product" && !isNew && reading.status === "done" ? reading.answer.matches : [];
  const waiting = step === "product" && reading.status === "reading";

  const categories = meta.status === "ready" ? meta.meta.categories.filter((category) => !category.parentId) : [];
  const { problems, clean } = checkNewProductForm(
    {
      ...values,
      // Checked by count here; the server checks the uploaded files.
      photos: photos.map((photo) => photo.uri),
      variants: sizes.map((size) => ({
        label: size.label,
        price: parseMadText(size.price) ?? Number.NaN,
        compareAtPrice: parseMadText(size.compareAtPrice),
        stock: parseStockText(size.stock),
      })),
      note,
    },
    new Set(categories.map((category) => category.id)),
  );
  const shown = (field: NewProductField | `variant:${number}`) => (tried.has(step) ? problems[field] : undefined);
  const stepHasProblems = (which: Step) =>
    STEP_FIELDS[which].some((field) => problems[field]) || (which === "sizes" && Object.keys(problems).some((key) => key.startsWith("variant:")));

  const unconfirmed = (STEP_CHECKS[step] ?? []).some((field) => form.check.includes(field));
  const toConfirm = (field: DraftField, label: string) =>
    form.check.includes(field) && <ToConfirm field={label} missed={tried.has(step)} onConfirm={() => setForm((current) => confirmDraft(current, field))} />;
  const makeMain = (uri: string) => {
    selectionHaptic();
    setOwnOrder(true);
    setPhotos((current) => [...current.filter((photo) => photo.uri === uri), ...current.filter((photo) => photo.uri !== uri)]);
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/my-shop/products" as Href));
  const last = stepIndex === STEPS.length - 1;
  const next = () => {
    if (stepHasProblems(step) || unconfirmed) {
      setTried((current) => new Set([...current, step]));
      return;
    }
    if (step === "photos") void read(photos);
    if (!last) {
      setStepIndex(stepIndex + 1);
      return;
    }
    if (!clean) return;
    const category = categories.find((item) => item.id === values.categoryId);
    sendNewProduct(api, {
      draft: { ...clean, ingredients: values.ingredients, benefits: values.benefits, photos },
      brandLabel: clean.brandName,
      icon: category?.icon ?? null,
      locale,
    });
    close();
    alerts.success({ title: t("alerts.productSent"), message: t("alerts.productSentBody") });
  };

  const addPhotos = async (source: "camera" | "library") => {
    const room = MAX_PRODUCT_PHOTOS - photos.length;
    if (room <= 0) return;
    let result: ImagePicker.ImagePickerResult;
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        alerts.warning({
          title: t("market.listing.cameraDeniedTitle"),
          message: t("market.listing.cameraDeniedBody"),
          action: { label: t("alerts.openSettings"), onPress: () => void Linking.openSettings() },
        });
        return;
      }
      result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 });
    } else {
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsMultipleSelection: true, selectionLimit: room });
    }
    if (result.canceled) return;
    setPhotos((current) => [...current, ...result.assets.map((asset) => ({ uri: asset.uri, width: asset.width, height: asset.height, source }))].slice(0, MAX_PRODUCT_PHOTOS));
  };

  const updateSize = (key: number, change: Partial<SizeDraft>) => setSizes((current) => current.map((size) => (size.key === key ? { ...size, ...change } : size)));

  const titles: Record<Step, { title: string; subtitle: string }> = {
    photos: { title: t("market.newProduct.photosTitle"), subtitle: t("market.newProduct.photosSubtitle") },
    product:
      matches.length > 0
        ? { title: t("market.newProduct.draft.matchTitle"), subtitle: t("market.newProduct.draft.matchBody") }
        : { title: t("market.newProduct.productTitle"), subtitle: t("market.newProduct.productSubtitle") },
    details: { title: t("market.newProduct.detailsTitle"), subtitle: t("market.newProduct.detailsSubtitle") },
    care: { title: t("market.newProduct.careTitle"), subtitle: t("market.newProduct.careSubtitle") },
    sizes: { title: t("market.newProduct.sizesTitle"), subtitle: t("market.newProduct.sizesSubtitle") },
    review: { title: t("market.newProduct.reviewTitle"), subtitle: t("market.newProduct.reviewSubtitle") },
  };

  const skippable = (step === "details" && !values.description && !values.ingredients) || (step === "care" && !values.benefits && !values.usage && values.concerns.length === 0);

  return (
    <StepFlow
      steps={STEPS.map((key) => ({ key, ...titles[key] }))}
      index={stepIndex}
      onBack={() => setStepIndex((i) => Math.max(0, i - 1))}
      onClose={close}
      footer={
        waiting ? (
          <SecondaryButton label={t("market.newProduct.draft.byHand")} onPress={byHand} />
        ) : matches.length > 0 ? (
          <SecondaryButton label={t("market.newProduct.draft.noneOfThese")} onPress={() => setIsNew(true)} />
        ) : (
          <>
            {tried.has(step) && (stepHasProblems(step) || unconfirmed) && (
              <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mb-2 text-center font-sans-medium text-[13px]" style={{ color: colors.danger }}>
                {t(stepHasProblems(step) ? "market.myShop.fixFields" : "market.newProduct.draft.confirmAll")}
              </Text>
            )}
            <PrimaryButton label={last ? t("market.newProduct.send") : skippable ? t("market.newProduct.skip") : t("flow.continue")} disabled={meta.status !== "ready"} onPress={next} />
          </>
        )
      }
    >
      {step === "photos" && <PhotosStep photos={photos} onAdd={addPhotos} onRemove={(uri) => setPhotos((current) => current.filter((photo) => photo.uri !== uri))} error={shown("photos")} />}

      {waiting && <ReadingPhotos photos={photos} />}
      {matches.length > 0 && <MatchesFound products={matches} />}
      {step === "product" && !waiting && matches.length === 0 && <ReadingNote reading={reading} />}
      {step === "product" && !waiting && matches.length === 0 && (
        <GlassSurface radius={16} className="p-4">
          <BrandField
            brandId={values.brandId}
            value={values.brandName}
            onChange={(brandName) => edit("brand", { brandName, brandId: null })}
            onPick={(brand) => {
              selectionHaptic();
              edit("brand", { brandId: brand.id, brandName: brand.name });
            }}
          />
          {toConfirm("brand", t("market.newProduct.brand"))}
          {shown("brand") && <FieldError text={t("market.newProduct.brandError")} />}

          <Label text={t("market.newProduct.name")} />
          <TextInput
            accessibilityLabel={t("market.newProduct.name")}
            value={values.name}
            onChangeText={(name) => edit("name", { name })}
            placeholder={t("market.newProduct.namePlaceholder")}
            placeholderTextColor={colors.foregroundMuted}
            maxLength={PRODUCT_NAME_MAX + 10}
            className={`mt-2 h-[50px] ${inputClass}`}
          />
          {toConfirm("name", t("market.newProduct.name"))}
          {shown("name") && <FieldError text={t("market.newProduct.nameError")} />}

          <Label text={t("market.newProduct.category")} />
          <View className="mt-2 flex-row flex-wrap gap-2">
            {categories.map((category) => {
              const selected = category.id === values.categoryId;
              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    selectionHaptic();
                    edit("category", { categoryId: category.id });
                  }}
                  className={`h-10 flex-row items-center gap-1.5 rounded-full px-3.5 active:opacity-70 ${selected ? "" : "border border-border bg-surface-muted/90 dark:border-glass-edge/80 dark:bg-glass/60"}`}
                  style={selected ? { backgroundColor: colors.brand } : undefined}
                >
                  <SymbolView name={categoryIcon(category.icon)} size={14} tintColor={selected ? "#FFFFFF" : colors.mark} />
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px]" style={{ color: selected ? "#FFFFFF" : colors.heading }}>
                    {pickLocalized(category.names, locale)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {toConfirm("category", t("market.newProduct.category"))}
          {shown("category") && <FieldError text={t("market.newProduct.categoryError")} />}
        </GlassSurface>
      )}

      {step === "details" && (
        <GlassSurface radius={16} className="p-4">
          <Text className="text-left font-sans-medium text-label-lg text-foreground">{t("market.newProduct.description")}</Text>
          <TextInput
            accessibilityLabel={t("market.newProduct.description")}
            value={values.description}
            onChangeText={(description) => edit("description", { description })}
            placeholder={t("market.newProduct.descriptionPlaceholder")}
            placeholderTextColor={colors.foregroundMuted}
            multiline
            maxLength={PRODUCT_DESCRIPTION_MAX + 20}
            className={`mt-2 min-h-[110px] py-3 ${inputClass}`}
            style={{ textAlignVertical: "top" }}
          />
          {toConfirm("description", t("market.newProduct.description"))}
          {shown("description") && <FieldError text={t("market.newProduct.descriptionError")} />}

          <Label text={t("market.newProduct.ingredients")} />
          <TextInput
            accessibilityLabel={t("market.newProduct.ingredients")}
            value={values.ingredients}
            onChangeText={(ingredients) => edit("ingredients", { ingredients })}
            placeholder="Aqua, Glycerin, Niacinamide…"
            placeholderTextColor={colors.foregroundMuted}
            multiline
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={INGREDIENTS_MAX + 20}
            className={`mt-2 min-h-[110px] py-3 ${inputClass}`}
            style={{ textAlign: "left", textAlignVertical: "top", writingDirection: "ltr" }}
          />
          {toConfirm("ingredients", t("market.newProduct.ingredients"))}
          {shown("ingredients") ? (
            <FieldError text={t("market.newProduct.ingredientsError")} />
          ) : (
            <Text maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
              {t("market.newProduct.ingredientsHint")}
            </Text>
          )}
        </GlassSurface>
      )}

      {step === "care" && (
        <GlassSurface radius={16} className="p-4">
          <Text className="text-left font-sans-medium text-label-lg text-foreground">{t("market.newProduct.benefits")}</Text>
          <TextInput
            accessibilityLabel={t("market.newProduct.benefits")}
            value={values.benefits}
            onChangeText={(benefits) => edit("benefits", { benefits })}
            placeholder={t("market.newProduct.benefitsPlaceholder")}
            placeholderTextColor={colors.foregroundMuted}
            multiline
            maxLength={MAX_BENEFITS * BENEFIT_MAX + 20}
            className={`mt-2 min-h-[96px] py-3 ${inputClass}`}
            style={{ textAlignVertical: "top" }}
          />
          {toConfirm("benefits", t("market.newProduct.benefits"))}
          {shown("benefits") ? <FieldError text={t("market.newProduct.benefitsError")} /> : <Hint>{t("market.newProduct.benefitsHint")}</Hint>}

          <Label text={t("market.newProduct.concerns")} />
          <Hint>{t("market.newProduct.concernsHint")}</Hint>
          <View className="mt-2.5 flex-row flex-wrap gap-2">
            {PROFILE_CONCERNS.map((concern) => {
              const selected = values.concerns.includes(concern);
              return (
                <Pressable
                  key={concern}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    selectionHaptic();
                    edit("concerns", { concerns: selected ? values.concerns.filter((item) => item !== concern) : [...values.concerns, concern] });
                  }}
                  className={`h-10 justify-center rounded-full px-3.5 active:opacity-70 ${selected ? "" : "border border-border bg-surface-muted/90 dark:border-glass-edge/80 dark:bg-glass/60"}`}
                  style={selected ? { backgroundColor: colors.brand } : undefined}
                >
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px]" style={{ color: selected ? "#FFFFFF" : colors.heading }}>
                    {t(`skinConcerns.${concern}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {toConfirm("concerns", t("market.newProduct.concerns"))}

          <Label text={t("market.newProduct.usage")} />
          <TextInput
            accessibilityLabel={t("market.newProduct.usage")}
            value={values.usage}
            onChangeText={(usage) => edit("usage", { usage })}
            placeholder={t("market.newProduct.usagePlaceholder")}
            placeholderTextColor={colors.foregroundMuted}
            multiline
            maxLength={USAGE_MAX + 20}
            className={`mt-2 min-h-[84px] py-3 ${inputClass}`}
            style={{ textAlignVertical: "top" }}
          />
          {toConfirm("usage", t("market.newProduct.usage"))}
          {shown("usage") && <FieldError text={t("market.newProduct.usageError")} />}
        </GlassSurface>
      )}

      {step === "sizes" && (
        <>
          {sizes.map((size, i) => (
            <GlassSurface key={size.key} radius={16} className={i === 0 ? "p-4" : "mt-4 p-4"}>
              <View className="flex-row items-end gap-3">
                <View className="flex-1">
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
                    {t("market.newProduct.size")}
                  </Text>
                  <TextInput
                    accessibilityLabel={t("market.newProduct.size")}
                    value={size.label}
                    onChangeText={(label) => updateSize(size.key, { label })}
                    placeholder={t("market.newProduct.sizePlaceholder")}
                    placeholderTextColor={colors.foregroundSubtle}
                    maxLength={VARIANT_LABEL_MAX + 5}
                    className={`mt-1.5 h-[48px] ${inputClass}`}
                    style={shown(`variant:${i}`) === "label" || shown(`variant:${i}`) === "duplicate" ? { borderColor: colors.danger } : null}
                  />
                </View>
                {sizes.length > 1 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("market.newProduct.removeSize")}
                    hitSlop={8}
                    onPress={() => setSizes((current) => current.filter((item) => item.key !== size.key))}
                    className="h-[48px] w-10 items-center justify-center active:opacity-60"
                  >
                    <SymbolView name={{ ios: "trash", android: "delete" }} size={17} tintColor={colors.foregroundMuted} />
                  </Pressable>
                )}
              </View>
              <View className="mt-3">
                <PriceLineFields line={size} onChange={(change) => updateSize(size.key, change)} problem={shown(`variant:${i}`)} />
              </View>
            </GlassSurface>
          ))}
          {sizes.length < MAX_VARIANTS && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setSizes((current) => [...current, { key: Math.max(...current.map((item) => item.key)) + 1, label: "", price: "", compareAtPrice: "", stock: "" }])}
              className="mt-4 h-11 flex-row items-center justify-center gap-2 rounded-full border border-dashed active:opacity-60"
              style={{ borderColor: colors.searchFieldEdge }}
            >
              <SymbolView name={{ ios: "plus", android: "add" }} size={14} weight="semibold" tintColor={colors.mark} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-mark">
                {t("market.newProduct.addSize")}
              </Text>
            </Pressable>
          )}
          {shown("variants") && <FieldError text={t("market.listing.noSizeError")} />}
        </>
      )}

      {step === "review" && clean && (
        <>
          <ProductPreview
            product={{
              ...clean,
              brand: clean.brandName,
              newBrand: !clean.brandId,
              category: pickLocalized(categories.find((item) => item.id === clean.categoryId)?.names ?? {}, locale),
              concerns: PROFILE_CONCERNS.filter((concern) => clean.concerns.includes(concern)).map((concern) => t(`skinConcerns.${concern}`)),
              sizes: clean.variants,
            }}
            photos={photos}
            onMain={makeMain}
            locale={locale}
          />
          <View className="mt-4 gap-3 px-1">
            <Tip icon={{ ios: "checkmark.shield", android: "verified_user" }} text={t("market.newProduct.reviewNote")} />
            {reading.status === "done" && reading.answer.draft.simulatable && <Tip icon={{ ios: "sparkles", android: "auto_awesome" }} text={t("market.newProduct.draft.simulate")} />}
          </View>
          <Text className="mt-5 px-1 text-left font-sans-medium text-label-lg text-foreground">{t("market.listing.note")}</Text>
          <TextInput
            accessibilityLabel={t("market.listing.note")}
            value={note}
            onChangeText={setNote}
            placeholder={t("market.listing.notePlaceholder")}
            placeholderTextColor={colors.foregroundMuted}
            multiline
            maxLength={OFFER_NOTE_MAX}
            className={`mt-2 min-h-[72px] py-3 ${inputClass}`}
            style={{ textAlignVertical: "top" }}
          />
        </>
      )}
    </StepFlow>
  );
}

function Label({ text }: { text: string }) {
  return <Text className="mt-5 text-left font-sans-medium text-label-lg text-foreground">{text}</Text>;
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <Text maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
      {children}
    </Text>
  );
}

function PhotosStep({ photos, onAdd, onRemove, error }: { photos: ProductPhoto[]; onAdd: (source: "camera" | "library") => void; onRemove: (uri: string) => void; error?: string }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - 40 - 20) / 3);
  return (
    <>
      <View className="flex-row flex-wrap gap-2.5">
        {photos.map((photo, i) => (
          <View key={photo.uri} className="overflow-hidden rounded-[20px]" style={{ width: tile, height: tile }}>
            <Image source={{ uri: photo.uri }} style={{ width: tile, height: tile }} contentFit="cover" accessible={false} />
            {i === 0 && (
              <View className="absolute bottom-2 start-2 rounded-full px-2 py-0.5" style={{ backgroundColor: colors.paywallScrim }}>
                <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[11px] text-white">
                  {t("market.newProduct.mainPhoto")}
                </Text>
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("market.newProduct.removePhoto")}
              hitSlop={6}
              onPress={() => onRemove(photo.uri)}
              className="absolute end-2 top-2 h-7 w-7 items-center justify-center rounded-full active:opacity-70"
              style={{ backgroundColor: colors.paywallScrim }}
            >
              <SymbolView name={{ ios: "xmark", android: "close" }} size={11} weight="bold" tintColor="#FFFFFF" />
            </Pressable>
          </View>
        ))}
        {photos.length < MAX_PRODUCT_PHOTOS && (
          <View
            className="items-center justify-center rounded-[20px] border border-dashed"
            style={{ width: tile, height: tile, borderColor: error ? colors.danger : colors.searchFieldEdge, backgroundColor: `${colors.marketCard}99` }}
          >
            <SymbolView name={{ ios: "photo.on.rectangle.angled", android: "add_photo_alternate" }} size={26} weight="light" tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.1} className="text-left mt-1.5 font-sans text-[12px] text-foreground-muted">
              {t("market.newProduct.photoCount", { count: photos.length, max: MAX_PRODUCT_PHOTOS })}
            </Text>
          </View>
        )}
      </View>
      {error && <FieldError text={t("market.newProduct.photosError")} />}

      <View className="mt-5 flex-row gap-2.5">
        <PhotoSource icon={{ ios: "camera", android: "photo_camera" }} label={t("market.newProduct.takePhoto")} onPress={() => onAdd("camera")} disabled={photos.length >= MAX_PRODUCT_PHOTOS} />
        <PhotoSource icon={{ ios: "photo.on.rectangle", android: "photo_library" }} label={t("market.newProduct.choosePhotos")} onPress={() => onAdd("library")} disabled={photos.length >= MAX_PRODUCT_PHOTOS} />
      </View>

      <View className="mt-6 gap-3 px-1">
        <Tip icon={{ ios: "sun.max", android: "light_mode" }} text={t("market.newProduct.tipLight")} />
        <Tip icon={{ ios: "text.viewfinder", android: "document_scanner" }} text={t("market.newProduct.tipLabel")} />
      </View>
    </>
  );
}

function PhotoSource({ icon, label, onPress, disabled }: { icon: SymbolViewProps["name"]; label: string; onPress: () => void; disabled: boolean }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} className="flex-1" style={{ opacity: disabled ? 0.45 : 1 }}>
      {({ pressed }) => (
        <GlassSurface radius={16} className="items-center gap-2 py-4" elevated={false}>
          <View style={{ opacity: pressed ? 0.6 : 1 }} className="items-center gap-2">
            <SymbolView name={icon} size={22} tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-heading">
              {label}
            </Text>
          </View>
        </GlassSurface>
      )}
    </Pressable>
  );
}

function Tip({ icon, text }: { icon: SymbolViewProps["name"]; text: string }) {
  const colors = useThemeColors();
  return (
    <View className="flex-row gap-3">
      <SymbolView name={icon} size={16} tintColor={colors.mark} style={{ marginTop: 2 }} />
      <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {text}
      </Text>
    </View>
  );
}

/** The brand, typed with suggestions from the catalog; a brand it doesn't know is added for review. */
function BrandField({ brandId, value, onChange, onPick }: { brandId: string | null; value: string; onChange: (value: string) => void; onPick: (brand: { id: string; name: string }) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const matches = useCatalogMatches(brandId ? "" : value);
  const brands = matches.status === "ready" ? matches.matches.brands.slice(0, 4) : matches.status === "loading" ? (matches.matches?.brands.slice(0, 4) ?? []) : [];
  const exact = brands.find((brand) => brand.name.toLowerCase() === value.trim().toLowerCase());
  return (
    <>
      <Text className="text-left font-sans-medium text-label-lg text-foreground">{t("market.newProduct.brand")}</Text>
      <View className={`mt-2 h-[50px] flex-row items-center gap-3 ${inputClass}`}>
        <TextInput
          accessibilityLabel={t("market.newProduct.brand")}
          value={value}
          onChangeText={onChange}
          placeholder={t("market.newProduct.brandPlaceholder")}
          placeholderTextColor={colors.foregroundMuted}
          autoCorrect={false}
          autoCapitalize="words"
          maxLength={BRAND_NAME_MAX + 10}
          className="h-full flex-1 text-left font-sans text-body-lg text-foreground"
        />
        {brandId && <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={17} tintColor={colors.mark} />}
      </View>
      {!brandId && brands.length > 0 && (
        <View className="mt-2 flex-row flex-wrap gap-2">
          {brands.map((brand) => (
            <Pressable
              key={brand.id}
              accessibilityRole="button"
              onPress={() => onPick(brand)}
              className="h-9 justify-center rounded-full border border-border bg-surface-muted/90 px-3.5 active:opacity-70 dark:border-glass-edge/80 dark:bg-glass/60"
            >
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
                {brand.name}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!brandId && !exact && value.trim().length >= 2 && matches.status === "ready" && (
        // The sentence starts with the (Latin) brand: its direction is set, not guessed from it.
        <Text
          maxFontSizeMultiplier={1.3}
          className="mt-1.5 px-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted"
          style={{ writingDirection: I18nManager.isRTL ? "rtl" : "ltr" }}
        >
          {t("market.newProduct.newBrandHint", { brand: value.trim() })}
        </Text>
      )}
    </>
  );
}
