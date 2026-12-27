import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, KeyboardAvoidingView, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { ProgressRing } from "@/components/schedule/progress-ring";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { openReport } from "@/lib/report";
import { useApi } from "@/lib/api";
import { type ProductPhoto, useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import {
  addLabelPhoto,
  analyzeProductPhoto,
  enterProductManually,
  loadScan,
  type ProductScanDto,
  useImageWidths,
} from "@/lib/simulation-client";
import { flowPath } from "@/lib/simulation-flow";
import { useThemeColors } from "@/theme/colors";
import { TextInput } from "@/components/text-input";
import { useMotion } from "@/theme/motion";

import { AnalysisLoader } from "./analysis-loader";
import { alertFlowError, flowErrorText, isTryLater } from "./flow-errors";
import { AvailableInShops } from "./available-in-shops";
import { ProductCard, ReportLink, SecondaryButton, SectionTitle, StatusPill } from "./parts";

/** "Good match" and friends, from the 0–10 relevance score. */
export function matchLabel(score: number) {
  return score >= 7 ? "strong" : score >= 5 ? "good" : score >= 3 ? "partial" : "low";
}

/**
 * Product analysis (design: "Product analysis"): uploads the photo, reads the label, and shows what
 * was read (brand, name, category, legible ingredients, printed benefits) apart from what could not
 * be verified, with the relevance score for the user's profile. Guided recovery when the label
 * can't be read: an ingredient-label photo, typing the product's name, or a new photo. While a new
 * photo is read, the screen is an illustrated loading step (AnalysisLoader); a successful reading
 * plays its success clip before the results appear.
 */
export function ProductAnalysisScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  const api = useApi();
  const { thumb } = useImageWidths();
  const draft = useFreeSimulationDraft();
  const params = useLocalSearchParams<{ scanId?: string; profileId?: string }>();
  const profileId = params.profileId ?? draft.profile?.id ?? null;
  const photo = draft.productPhoto;
  const scanId = params.scanId ?? draft.scan?.scanId ?? null;

  const [scan, setScan] = useState<ProductScanDto | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState<{ brand: string; name: string } | null>(null);
  // The results show once the loading step has finished (at once for a scan read before).
  const [showResults, setShowResults] = useState(false);
  const started = useRef<string | null>(null);

  const retake = () => (router.canGoBack() ? router.back() : router.replace(flowPath("scan")));

  const analyze = useCallback(async () => {
    setFailure(null);
    try {
      if (scanId) {
        setScan(await loadScan(api, scanId, thumb));
        setShowResults(true);
      } else if (photo && draft.scan) {
        setShowResults(false);
        const result = await analyzeProductPhoto(api, { requestId: draft.scan.requestId, photo, skinProfileId: profileId, thumb });
        draft.setScanId(photo.uri, result.id);
        setScan(result);
      } else {
        // Nothing to analyze (e.g. the app was restarted on this step): offer to take the photo again.
        setFailure(new Error("no_photo"));
      }
    } catch (err) {
      console.warn("Product analysis failed:", err);
      setFailure(err);
    }
    // The draft's setters are stable enough here: one analysis per photo request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, scanId, photo?.uri, draft.scan?.requestId, profileId, thumb]);

  // One analysis per photo request (the server also dedupes it by request id).
  useEffect(() => {
    const key = scanId ?? draft.scan?.requestId ?? "none";
    if (started.current === key) return;
    started.current = key;
    void analyze();
  }, [analyze, scanId, draft.scan?.requestId]);

  const pickLabelPhoto = () => {
    const take = async (source: "camera" | "library") => {
      try {
        const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.85 };
        if (source === "camera") {
          const permission = await ImagePicker.requestCameraPermissionsAsync();
          if (!permission.granted) return;
        }
        const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
        if (result.canceled || !scan) return;
        const asset = result.assets[0];
        const label: ProductPhoto = { uri: asset.uri, width: asset.width, height: asset.height, source };
        setBusy(true);
        setScan(await addLabelPhoto(api, scan.id, label, profileId, thumb));
      } catch (err) {
        alertFlowError(t, err, "label-photo");
      } finally {
        setBusy(false);
      }
    };
    Alert.alert(t("productAnalysis.labelPhotoTitle"), t("productAnalysis.labelPhotoBody"), [
      { text: t("productAnalysis.takePhoto"), onPress: () => void take("camera") },
      { text: t("scanProduct.gallery"), onPress: () => void take("library") },
      { text: t("simulation.cancel"), style: "cancel" },
    ]);
  };

  const submitManual = async () => {
    if (!scan || !manual?.name.trim()) return;
    setBusy(true);
    try {
      setScan(await enterProductManually(api, scan.id, { brand: manual.brand.trim(), name: manual.name.trim() }, profileId, thumb));
      setManual(null);
    } catch (err) {
      alertFlowError(t, err, "manual-entry");
    } finally {
      setBusy(false);
    }
  };

  const usable = scan && (scan.status === "identified" || scan.status === "partial") && !!(scan.product.name || scan.product.brand);
  const photoUri = photo?.uri ?? scan?.imageUrl ?? null;
  // Results rise in as they arrive; the ingredient chips pop in one by one after them.
  const enter = motion.rise(40, 18);
  // A reading that can't be used has nothing to celebrate: it shows at once.
  const resultsShown = showResults || (!!scan && !usable);
  const loadingStep = !resultsShown && failure === null;

  return (
    // While reading, the screen takes the illustration videos' own background (a video can't be
    // transparent), and the loader carries the leaves across the video, so only the bottle stands out.
    <View className="flex-1 bg-canvas" style={loadingStep ? { backgroundColor: colors.analysisStage } : undefined}>
      <LeafBackdrop />

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          className="flex-1"
          // While reading, the content fills the screen so the illustration can sit in its middle.
          contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: 24, flexGrow: loadingStep ? 1 : undefined }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          // Nothing to scroll while reading (and the leaves over the video stay lined up).
          bounces={!loadingStep}
        >
          <StepHeader title={t("productAnalysis.title")} subtitle={t("productAnalysis.subtitle")} onBack={retake} />

          <View className={loadingStep ? "mt-5 flex-1 justify-center" : "mt-5"} style={{ paddingHorizontal: STEP_PADDING_X }}>
            {loadingStep && (
              // Centered between the header and the button; a little above center reads as centered.
              <View style={{ marginBottom: 24 }}>
                <AnalysisLoader width={viewport.width - STEP_PADDING_X * 2} succeeded={!!usable} onDone={() => setShowResults(true)} />
              </View>
            )}

            {!loadingStep && (
              <ProductCard
                photoUri={photoUri}
                // Whatever was read, even for a photo we can't use (e.g. the brand of a household product).
                product={scan && (scan.product.name || scan.product.brand) ? scan.product : null}
                loading={!scan && !failure}
                placeholder={!scan && !failure ? t("productAnalysis.reading") : scan ? t("productAnalysis.nothingRead") : undefined}
                badge={
                  usable ? (
                    scan.verified ? (
                      <StatusPill tone="verified" label={t("productAnalysis.verified")} />
                    ) : (
                      <StatusPill tone="muted" label={t(scan.product.source === "manual" ? "productAnalysis.enteredByYou" : "productAnalysis.notVerified")} />
                    )
                  ) : undefined
                }
              />
            )}
            {/* Sold in the marketplace: its offers, once the results show. */}
            {resultsShown && usable && <AvailableInShops scanId={scan.id} className="mt-3" />}

            {failure !== null && (
              <Animated.View entering={enter}>
                <GlassSurface radius={16} className="mt-5 items-center px-6 py-6">
                  <SymbolView name={{ ios: "exclamationmark.triangle", android: "warning" }} size={26} tintColor={colors.mark} />
                  <Text maxFontSizeMultiplier={1.3} className="mt-3 text-center font-sans text-[15px] leading-[22px] text-foreground">
                    {flowErrorText(t, failure)}
                  </Text>
                </GlassSurface>
              </Animated.View>
            )}

            {resultsShown && scan && !usable && (
              <Animated.View entering={enter}>
                <GlassSurface radius={16} className="mt-5 px-5 py-5">
                  <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[18px] leading-[23px] text-heading">
                    {t(scan.status === "not_skincare" ? "productAnalysis.notSkincareTitle" : "productAnalysis.unreadableTitle")}
                  </Text>
                  <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
                    {t(scan.status === "not_skincare" ? "productAnalysis.notSkincareBody" : "productAnalysis.unreadableBody")}
                  </Text>
                </GlassSurface>
              </Animated.View>
            )}

            {resultsShown && usable && (
              <Animated.View entering={enter}>
                <SectionTitle>{t("productAnalysis.keyIngredients")}</SectionTitle>
                {scan.product.actives.length > 0 || scan.product.ingredients.length > 0 ? (
                  <View className="mt-3 flex-row flex-wrap gap-2">
                    {(scan.product.actives.length > 0 ? scan.product.actives.map((a) => (a.strength ? `${a.name} ${a.strength}` : a.name)) : scan.product.ingredients.slice(0, 6)).map(
                      (name, i) => (
                        <Animated.View key={name} entering={motion.pop(160 + i * 50)} className={`rounded-full px-3 py-1.5 ${GLASS_LITE}`}>
                          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px] text-heading">
                            {name}
                          </Text>
                        </Animated.View>
                      ),
                    )}
                  </View>
                ) : (
                  <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
                    {t("productAnalysis.ingredientsUnverified")}
                  </Text>
                )}

                <SectionTitle>{t("productAnalysis.benefits")}</SectionTitle>
                {scan.product.claims.length > 0 ? (
                  <View className="mt-2.5 gap-2">
                    {scan.product.claims.map((claim) => (
                      <View key={claim} className="flex-row items-start gap-2.5">
                        <SymbolView name={{ ios: "checkmark", android: "check" }} size={14} weight="semibold" tintColor={colors.mark} style={{ marginTop: 3 }} />
                        <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[15px] leading-[21px] text-foreground">
                          {claim}
                        </Text>
                      </View>
                    ))}
                    <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[12px] text-foreground-muted">
                      {t("productAnalysis.claimsSource")}
                    </Text>
                  </View>
                ) : (
                  <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
                    {t("productAnalysis.claimsUnverified")}
                  </Text>
                )}

                {scan.relevance && (
                  <GlassSurface radius={16} className="mt-6 px-5 py-4">
                    <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[16px] text-heading">
                      {t("productAnalysis.relevanceTitle")}
                    </Text>
                    <View className="mt-3 flex-row items-center gap-4">
                      <ProgressRing size={68} stroke={6} progress={scan.relevance.score / 10} color={colors.mark} trackColor={colors.accent}>
                        <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[16px] text-heading">
                          {t("productAnalysis.scoreOutOf", { score: scan.relevance.score })}
                        </Text>
                      </ProgressRing>
                      <View className="flex-1">
                        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] leading-[22px] text-heading">
                          {t(`productAnalysis.match.${matchLabel(scan.relevance.score)}`)}
                        </Text>
                        <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
                          {t("productAnalysis.targets", { count: scan.relevance.targeted, total: scan.relevance.concerns.length })}
                        </Text>
                      </View>
                    </View>
                  </GlassSurface>
                )}
              </Animated.View>
            )}

            {manual && (
              <GlassSurface radius={16} className="mt-5 px-5 py-5">
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] text-heading">
                  {t("productAnalysis.manualTitle")}
                </Text>
                {(["brand", "name"] as const).map((field) => (
                  <TextInput
                    key={field}
                    accessibilityLabel={t(`productAnalysis.${field}Field`)}
                    value={manual[field]}
                    onChangeText={(text) => setManual((m) => (m ? { ...m, [field]: text } : m))}
                    placeholder={t(`productAnalysis.${field}Field`)}
                    placeholderTextColor={colors.foregroundMuted}
                    selectionColor={colors.mark}
                    maxLength={field === "brand" ? 80 : 120}
                    autoCapitalize="words"
                    returnKeyType={field === "brand" ? "next" : "done"}
                    maxFontSizeMultiplier={1.3}
                    className={`mt-3 h-12 rounded-[14px] px-4 text-left font-sans text-[16px] text-foreground ${GLASS_LITE}`}
                  />
                ))}
                <View className="mt-4">
                  <SecondaryButton label={t("productAnalysis.useName")} onPress={() => void submitManual()} disabled={busy || !manual.name.trim()} />
                </View>
              </GlassSurface>
            )}
            {/* What was read from the label is AI output: it can be reported from here. */}
            {scan && (
              <ReportLink
                label={t("productAnalysis.reportProblem")}
                onPress={() => openReport({ kind: "analysis", subject: scan.id, label: scan.product.name ?? scan.product.brand })}
              />
            )}
          </View>
        </ScrollView>

        <View className="gap-3" style={{ paddingHorizontal: STEP_PADDING_X, paddingBottom: insets.bottom + 12, paddingTop: 8 }}>
          {isTryLater(failure) ? (
            // Reading again now would be refused the same way: only the way back.
            <SecondaryButton label={t("simulationFlow.back")} onPress={retake} />
          ) : failure !== null ? (
            <>
              <PrimaryButton label={t("simulationFlow.tryAgain")} onPress={() => void analyze()} />
              <SecondaryButton label={t("scanProduct.retake")} onPress={retake} />
            </>
          ) : scan && !usable ? (
            <>
              <PrimaryButton label={t("scanProduct.retake")} onPress={retake} />
              {scan.status !== "not_skincare" && (
                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <SecondaryButton label={t("productAnalysis.labelPhoto")} onPress={pickLabelPhoto} disabled={busy} />
                  </View>
                  <View className="flex-1">
                    <SecondaryButton label={t("productAnalysis.typeName")} onPress={() => setManual({ brand: "", name: "" })} disabled={busy} />
                  </View>
                </View>
              )}
            </>
          ) : (
            <>
              <PrimaryButton
                label={t(scan?.focus ? "seeOnMe.start" : "productAnalysis.seeRelevance")}
                loading={busy}
                disabled={!usable || !resultsShown}
                // It says what it is for: only that is asked about. Else the skin as described before
                // (the next screen asks for it when it never was).
                onPress={() =>
                  scan &&
                  (scan.focus
                    ? router.push({ pathname: flowPath("focus"), params: { scanId: scan.id } })
                    : router.push({ pathname: flowPath("relevance"), params: profileId ? { scanId: scan.id, profileId } : { scanId: scan.id } }))
                }
              />
              {resultsShown && usable && !scan.hasLabelPhoto && scan.product.ingredients.length === 0 && scan.product.source === "photo" && (
                <SecondaryButton label={t("productAnalysis.addLabelPhoto")} onPress={pickLabelPhoto} disabled={busy} />
              )}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
