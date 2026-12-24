import { type Href, router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, TextInput, View } from "react-native";

import { StepFlow } from "@/components/flow/step-flow";
import { GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { FieldError, ProductSummary } from "@/components/market/listing-parts";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { sendCorrection, useCorrectionDraft } from "@/lib/marketplace/corrections";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import {
  checkCorrectionForm,
  CORRECTION_FIELDS,
  CORRECTION_NOTE_MAX,
  type CorrectionField,
  type CorrectionProblem,
  INGREDIENTS_MAX,
  isMarketLocale,
  type MarketLocale,
  pickLocalized,
  PRODUCT_DESCRIPTION_MAX,
  PRODUCT_NAME_MAX,
} from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

type Step = "what" | "fix" | "note";

const FIELD_ICONS: Record<CorrectionField, SymbolViewProps["name"]> = {
  name: { ios: "textformat", android: "title" },
  category: { ios: "square.grid.2x2", android: "category" },
  description: { ios: "text.alignleft", android: "notes" },
  ingredients: { ios: "list.bullet", android: "format_list_bulleted" },
  other: { ios: "ellipsis.bubble", android: "chat" },
};

const inputClass = "rounded-2xl border border-input/80 bg-surface/70 px-4 font-sans text-body-lg text-foreground dark:bg-surface/50";

function Label({ text }: { text: string }) {
  return <Text className="text-left font-sans-medium text-label-lg text-foreground">{text}</Text>;
}

/**
 * Suggest a correction to a product's shared data (PLAN.md 7.2: sellers suggest, admins apply), over
 * the whole screen: what needs fixing, the fix (prefilled with what the product says now), then a
 * note for Neem. Sending goes back to the offer at once, which shows the suggestion as sent while it
 * goes out in the background (rule 6). Neem checks it before the product changes for every shop.
 */
export default function SuggestCorrection() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const meta = useMarketplaceMeta();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const { state, retry } = useCorrectionDraft(slug);
  const draft = state.status === "ready" ? state.draft : null;

  const [stepIndex, setStepIndex] = useState(0);
  const [tried, setTried] = useState<ReadonlySet<Step>>(new Set());
  const [fields, setFields] = useState<readonly CorrectionField[]>([]);
  // null: still what the product says (the draft may arrive after the screen opens).
  const [name, setName] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [ingredients, setIngredients] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const current = {
    name: draft?.product.name ?? "",
    categoryId: draft?.product.categoryId ?? "",
    description: draft?.product.description[locale] ?? "",
    ingredients: draft?.product.ingredients ?? [],
  };
  const form = {
    fields,
    name: name ?? current.name,
    categoryId: categoryId ?? current.categoryId,
    description: description ?? current.description,
    ingredients: ingredients ?? current.ingredients.join(", "),
    note,
  };
  const categories = meta.status === "ready" ? meta.meta.categories.filter((category) => !category.parentId) : [];
  const { problems, clean } = checkCorrectionForm(form, locale, new Set(categories.map((category) => category.id)), current);

  // Only "something else": nothing to type but the note.
  const steps: Step[] = fields.some((field) => field !== "other") ? ["what", "fix", "note"] : ["what", "note"];
  const step = steps[Math.min(stepIndex, steps.length - 1)]!;
  const stepProblems = (which: Step) =>
    which === "what" ? !!problems.fields : which === "fix" ? !!(problems.name || problems.category || problems.description || problems.ingredients) : !!problems.note;
  const shown = (field: CorrectionField | "fields" | "note"): CorrectionProblem | undefined => (tried.has(step) ? problems[field] : undefined);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/my-shop/products" as Href));
  const last = step === "note";
  const next = () => {
    if (!draft) return;
    if (stepProblems(step)) {
      setTried((done) => new Set([...done, step]));
      return;
    }
    if (!last) {
      setStepIndex(steps.indexOf(step) + 1);
      return;
    }
    if (!clean || !slug) return;
    sendCorrection(api, slug, { ...form, fields: [...fields] }, locale, draft.product.name);
    close();
    alerts.success({ id: `correction:${slug}`, title: t("alerts.correctionSent"), message: t("alerts.correctionSentBody") });
  };

  const toggle = (field: CorrectionField) => {
    selectionHaptic();
    setFields((chosen) => (chosen.includes(field) ? chosen.filter((item) => item !== field) : CORRECTION_FIELDS.filter((item) => item === field || chosen.includes(item))));
  };

  const problemText = (field: "name" | "category" | "description" | "ingredients", problem: CorrectionProblem) =>
    problem === "unchanged"
      ? t("market.correction.unchanged")
      : field === "name"
        ? t("market.newProduct.nameError")
        : field === "category"
          ? t("market.newProduct.categoryError")
          : problem === "missing"
            ? t(field === "description" ? "market.correction.descriptionMissing" : "market.correction.ingredientsMissing")
            : t(field === "description" ? "market.newProduct.descriptionError" : "market.newProduct.ingredientsError");

  const titles: Record<Step, { title: string; subtitle: string }> = {
    what: { title: t("market.correction.whatTitle"), subtitle: t("market.correction.whatSubtitle") },
    fix: { title: t("market.correction.fixTitle"), subtitle: t("market.correction.fixSubtitle") },
    note: { title: t("market.correction.noteTitle"), subtitle: t(fields.includes("other") ? "market.correction.noteSubtitleOther" : "market.correction.noteSubtitle") },
  };

  return (
    <StepFlow
      steps={steps.map((key) => ({ key, ...titles[key] }))}
      index={steps.indexOf(step)}
      onBack={() => (step === "what" ? close() : setStepIndex(steps.indexOf(step) - 1))}
      onClose={close}
      footer={<PrimaryButton label={last ? t("market.correction.send") : t("flow.continue")} icon={last ? { ios: "paperplane", android: "send" } : undefined} disabled={!draft} onPress={next} />}
    >
      {state.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="gap-4">
          <Skeleton height={82} radius={22} />
          <Skeleton height={300} radius={24} />
        </SkeletonGroup>
      ) : state.status === "error" ? (
        <ErrorState title={state.notFound ? t("market.correction.notFound") : t("market.listing.loadFailed")} onRetry={state.notFound ? undefined : retry} />
      ) : (
        <>
          {step === "what" && (
            <>
              <ProductSummary name={state.draft.product.name} brand={state.draft.product.brand} imagePath={state.draft.product.imagePath} icon={state.draft.product.icon} />
              {state.draft.open && (
                <Text maxFontSizeMultiplier={1.3} className="mt-3 px-1 text-left font-sans text-[13.5px] leading-[19px] text-foreground-muted">
                  {t("market.correction.replaces")}
                </Text>
              )}
              <GlassSurface radius={24} className="mt-4 py-1">
                {CORRECTION_FIELDS.map((field, i) => {
                  const selected = fields.includes(field);
                  return (
                    <View key={field}>
                      {i > 0 && <View className="mx-4 h-px bg-border dark:bg-glass-edge/70" />}
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected }}
                        onPress={() => toggle(field)}
                        className="min-h-[64px] flex-row items-center gap-3 px-4 py-3 active:opacity-70"
                      >
                        <View className="h-9 w-9 items-center justify-center rounded-full bg-surface-muted dark:bg-glass/70">
                          <SymbolView name={FIELD_ICONS[field]} size={16} tintColor={colors.mark} />
                        </View>
                        <View className="flex-1">
                          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[16px] text-heading">
                            {t(`market.correction.fields.${field}`)}
                          </Text>
                          <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                            {t(`market.correction.hints.${field}`)}
                          </Text>
                        </View>
                        <SymbolView
                          name={selected ? { ios: "checkmark.circle.fill", android: "check_circle" } : { ios: "circle", android: "radio_button_unchecked" }}
                          size={22}
                          tintColor={selected ? colors.brand : colors.foregroundSubtle}
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </GlassSurface>
              {shown("fields") && <FieldError text={t("market.correction.fieldsError")} />}
            </>
          )}

          {step === "fix" && (
            <View className="gap-4">
              {fields.includes("name") && (
                <GlassSurface radius={24} className="p-4">
                  <Label text={t("market.correction.fields.name")} />
                  <TextInput
                    accessibilityLabel={t("market.correction.fields.name")}
                    value={form.name}
                    onChangeText={setName}
                    maxLength={PRODUCT_NAME_MAX + 10}
                    className={`mt-2 h-[50px] ${inputClass}`}
                    style={{ textAlign: "auto" }}
                  />
                  {shown("name") && <FieldError text={problemText("name", shown("name")!)} />}
                </GlassSurface>
              )}
              {fields.includes("category") && (
                <GlassSurface radius={24} className="p-4">
                  <Label text={t("market.correction.fields.category")} />
                  <View className="mt-2 flex-row flex-wrap gap-2">
                    {categories.map((category) => {
                      const selected = category.id === form.categoryId;
                      return (
                        <Pressable
                          key={category.id}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          onPress={() => {
                            selectionHaptic();
                            setCategoryId(category.id);
                          }}
                          className={`h-10 flex-row items-center gap-1.5 rounded-full px-3.5 active:opacity-70 ${selected ? "" : "border border-border bg-surface-muted/90 dark:border-glass-edge/80 dark:bg-glass/60"}`}
                          style={selected ? { backgroundColor: colors.brand } : undefined}
                        >
                          <SymbolView name={categoryIcon(category.icon)} size={14} tintColor={selected ? colors.onBrand : colors.mark} />
                          <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[14px]" style={{ color: selected ? colors.onBrand : colors.heading }}>
                            {pickLocalized(category.names, locale)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {shown("category") && <FieldError text={problemText("category", shown("category")!)} />}
                </GlassSurface>
              )}
              {fields.includes("description") && (
                <GlassSurface radius={24} className="p-4">
                  <Label text={t("market.correction.fields.description")} />
                  <TextInput
                    accessibilityLabel={t("market.correction.fields.description")}
                    value={form.description}
                    onChangeText={setDescription}
                    placeholder={t("market.newProduct.descriptionPlaceholder")}
                    placeholderTextColor={colors.foregroundMuted}
                    multiline
                    maxLength={PRODUCT_DESCRIPTION_MAX + 20}
                    className={`mt-2 min-h-[120px] py-3 ${inputClass}`}
                    style={{ textAlign: "auto", textAlignVertical: "top" }}
                  />
                  {shown("description") ? (
                    <FieldError text={problemText("description", shown("description")!)} />
                  ) : (
                    <Text maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                      {t("market.correction.descriptionHint")}
                    </Text>
                  )}
                </GlassSurface>
              )}
              {fields.includes("ingredients") && (
                <GlassSurface radius={24} className="p-4">
                  <Label text={t("market.correction.fields.ingredients")} />
                  <TextInput
                    accessibilityLabel={t("market.correction.fields.ingredients")}
                    value={form.ingredients}
                    onChangeText={setIngredients}
                    placeholder="Aqua, Glycerin, Niacinamide…"
                    placeholderTextColor={colors.foregroundMuted}
                    multiline
                    autoCapitalize="words"
                    autoCorrect={false}
                    maxLength={INGREDIENTS_MAX + 20}
                    className={`mt-2 min-h-[120px] py-3 ${inputClass}`}
                    style={{ textAlign: "left", textAlignVertical: "top", writingDirection: "ltr" }}
                  />
                  {shown("ingredients") ? (
                    <FieldError text={problemText("ingredients", shown("ingredients")!)} />
                  ) : (
                    <Text maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                      {t("market.newProduct.ingredientsHint")}
                    </Text>
                  )}
                </GlassSurface>
              )}
            </View>
          )}

          {step === "note" && (
            <GlassSurface radius={24} className="p-4">
              <Label text={t("market.correction.noteLabel")} />
              <TextInput
                accessibilityLabel={t("market.correction.noteLabel")}
                value={note}
                onChangeText={setNote}
                placeholder={t("market.correction.notePlaceholder")}
                placeholderTextColor={colors.foregroundMuted}
                multiline
                maxLength={CORRECTION_NOTE_MAX + 20}
                className={`mt-2 min-h-[130px] py-3 ${inputClass}`}
                style={{ textAlign: "auto", textAlignVertical: "top" }}
              />
              {shown("note") && <FieldError text={t(shown("note") === "missing" ? "market.correction.noteRequired" : "market.correction.noteTooLong")} />}
            </GlassSurface>
          )}
        </>
      )}
    </StepFlow>
  );
}
