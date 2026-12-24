import * as ImagePicker from "expo-image-picker";
import { type Href, router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, Text, TextInput, View } from "react-native";

import { Image } from "@/components/app-image";
import { StepFlow } from "@/components/flow/step-flow";
import { GlassSurface } from "@/components/glass/glass-surface";
import { FieldError } from "@/components/market/listing-parts";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { selectionHaptic } from "@/lib/haptics";
import { sendVerification } from "@/lib/marketplace/my-shop";
import { BUSINESS_DOCUMENTS, type BusinessDocument, cleanDocumentNumber, DOCUMENT_NUMBER_MAX, documentNumberOk, ICE_LENGTH } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const STEPS = ["document", "documentPhoto", "idPhoto", "review"] as const;
type Step = (typeof STEPS)[number];

const DOCUMENT_ICONS: Record<BusinessDocument, SymbolViewProps["name"]> = {
  ice: { ios: "number", android: "tag" },
  rc: { ios: "building.columns", android: "account_balance" },
  auto_entrepreneur: { ios: "person.text.rectangle", android: "badge" },
};

const inputClass = "rounded-2xl border border-input/80 bg-surface/70 px-4 font-sans text-body-lg text-foreground dark:bg-surface/50";

/**
 * Get the Verified badge (PLAN.md 7.2), for the shop's owner, in four steps over the whole screen:
 * the business document and its number, a photo of it, a photo of the owner's ID, then a last look.
 * The photos are private: only Neem's team sees them, to check the shop. Sending goes back to My
 * shop at once, where the badge shows "in review" while the photos upload in the background (rule 6).
 */
export default function VerifyShop() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();

  const [stepIndex, setStepIndex] = useState(0);
  const step = STEPS[stepIndex]!;
  const [tried, setTried] = useState<ReadonlySet<Step>>(new Set());
  const [document, setDocument] = useState<BusinessDocument | null>(null);
  const [number, setNumber] = useState("");
  const [documentPhoto, setDocumentPhoto] = useState<ProductPhoto | null>(null);
  const [idPhoto, setIdPhoto] = useState<ProductPhoto | null>(null);

  const problems = {
    document: !document,
    number: !!document && !documentNumberOk(document, number),
    documentPhoto: !documentPhoto,
    idPhoto: !idPhoto,
  };
  const stepHasProblems = (which: Step) =>
    which === "document" ? problems.document || problems.number : which === "documentPhoto" ? problems.documentPhoto : which === "idPhoto" ? problems.idPhoto : false;
  const shown = (which: Step) => tried.has(which) && stepHasProblems(which);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/my-shop" as Href));
  const last = stepIndex === STEPS.length - 1;
  const next = () => {
    if (stepHasProblems(step)) {
      setTried((current) => new Set([...current, step]));
      return;
    }
    if (!last) {
      setStepIndex(stepIndex + 1);
      return;
    }
    if (!document || !documentPhoto || !idPhoto) return;
    sendVerification(api, { document, number: cleanDocumentNumber(number), documentPhoto, idPhoto });
    close();
    alerts.success({ id: "verification", title: t("alerts.verificationSent"), message: t("alerts.verificationSentBody") });
  };

  const pick = async (source: "camera" | "library", onPicked: (photo: ProductPhoto) => void) => {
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
    }
    try {
      result = source === "camera" ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    } catch {
      alerts.error({ title: t(source === "camera" ? "scanProduct.captureFailed" : "scanProduct.galleryFailed") });
      return;
    }
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) onPicked({ uri: asset.uri, width: asset.width, height: asset.height, source });
  };

  const documentName = document ? t(`market.verify.documents.${document}`) : "";
  const titles: Record<Step, { title: string; subtitle: string }> = {
    document: { title: t("market.verify.documentTitle"), subtitle: t("market.verify.documentSubtitle") },
    documentPhoto: { title: t("market.verify.documentPhotoTitle", { document: documentName }), subtitle: t("market.verify.documentPhotoSubtitle") },
    idPhoto: { title: t("market.verify.idPhotoTitle"), subtitle: t("market.verify.idPhotoSubtitle") },
    review: { title: t("market.verify.reviewTitle"), subtitle: t("market.verify.reviewSubtitle") },
  };

  return (
    <StepFlow
      steps={STEPS.map((key) => ({ key, ...titles[key] }))}
      index={stepIndex}
      onBack={() => setStepIndex((i) => Math.max(0, i - 1))}
      onClose={close}
      footer={
        <PrimaryButton
          label={last ? t("market.verify.send") : t("flow.continue")}
          icon={last ? { ios: "paperplane", android: "send" } : undefined}
          onPress={next}
        />
      }
    >
      {step === "document" && (
        <>
          <View className="gap-3" accessibilityRole="radiogroup">
            {BUSINESS_DOCUMENTS.map((kind) => (
              <DocumentOption
                key={kind}
                icon={DOCUMENT_ICONS[kind]}
                title={t(`market.verify.documents.${kind}`)}
                hint={t(`market.verify.documentHints.${kind}`)}
                selected={document === kind}
                onPress={() => {
                  selectionHaptic();
                  setDocument(kind);
                }}
              />
            ))}
          </View>
          {shown("document") && problems.document && <FieldError text={t("market.verify.documentError")} />}
          {document && (
            <GlassSurface radius={24} className="mt-5 p-4">
              <Text className="text-left font-sans-medium text-label-lg text-foreground">{t("market.verify.number", { document: documentName })}</Text>
              <TextInput
                accessibilityLabel={t("market.verify.number", { document: documentName })}
                value={number}
                onChangeText={setNumber}
                placeholder={document === "ice" ? "001234567000089" : t("market.verify.numberPlaceholder")}
                placeholderTextColor={colors.foregroundMuted}
                keyboardType={document === "ice" ? "number-pad" : "default"}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={DOCUMENT_NUMBER_MAX + 10}
                className={`mt-2 h-[50px] ${inputClass}`}
                style={[{ textAlign: "left", writingDirection: "ltr" }, shown("document") && problems.number ? { borderColor: colors.danger } : null]}
              />
              {shown("document") && problems.number ? (
                <FieldError text={document === "ice" ? t("market.verify.iceError", { count: ICE_LENGTH }) : t("market.verify.numberError")} />
              ) : (
                <Text maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                  {t("market.verify.numberHint")}
                </Text>
              )}
            </GlassSurface>
          )}
          <Private />
        </>
      )}

      {step === "documentPhoto" && (
        <PhotoStep
          photo={documentPhoto}
          onPick={(source) => void pick(source, setDocumentPhoto)}
          error={shown("documentPhoto") ? t("market.verify.photoError") : undefined}
          tips={[
            { icon: { ios: "rectangle.dashed", android: "crop_free" }, text: t("market.verify.tipWhole") },
            { icon: { ios: "sun.max", android: "light_mode" }, text: t("market.verify.tipLight") },
          ]}
        />
      )}

      {step === "idPhoto" && (
        <PhotoStep
          photo={idPhoto}
          onPick={(source) => void pick(source, setIdPhoto)}
          error={shown("idPhoto") ? t("market.verify.photoError") : undefined}
          tips={[
            { icon: { ios: "person.text.rectangle", android: "badge" }, text: t("market.verify.tipIdName") },
            { icon: { ios: "sun.max", android: "light_mode" }, text: t("market.verify.tipLight") },
          ]}
        />
      )}

      {step === "review" && (
        <>
          <GlassSurface radius={24} className="p-4">
            <View className="flex-row items-center gap-3">
              <SymbolView name={document ? DOCUMENT_ICONS[document] : DOCUMENT_ICONS.ice} size={18} tintColor={colors.mark} />
              <View className="flex-1">
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
                  {documentName}
                </Text>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading" style={{ writingDirection: "ltr" }}>
                  {cleanDocumentNumber(number)}
                </Text>
              </View>
            </View>
            <View className="mt-4 flex-row gap-3">
              <ReviewPhoto uri={documentPhoto?.uri} label={documentName} onPress={() => setStepIndex(1)} />
              <ReviewPhoto uri={idPhoto?.uri} label={t("market.verify.idLabel")} onPress={() => setStepIndex(2)} />
            </View>
          </GlassSurface>
          <View className="mt-6 gap-3 px-1">
            <Tip icon={{ ios: "clock", android: "schedule" }} text={t("market.verify.reviewTime")} />
            <Tip icon={{ ios: "checkmark.seal", android: "verified" }} text={t("market.verify.reviewBadge")} />
          </View>
          <Private />
        </>
      )}
    </StepFlow>
  );
}

function DocumentOption({ icon, title, hint, selected, onPress }: { icon: SymbolViewProps["name"]; title: string; hint: string; selected: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress}>
      {({ pressed }) => (
        <GlassSurface radius={22} elevated={false} className="p-4" style={{ borderWidth: 1.5, borderColor: selected ? colors.brand : "transparent" }}>
          <View className="flex-row items-center gap-3.5" style={{ opacity: pressed ? 0.6 : 1 }}>
            <View className="h-10 w-10 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/40">
              <SymbolView name={icon} size={18} tintColor={colors.mark} />
            </View>
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
                {title}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                {hint}
              </Text>
            </View>
            <SymbolView
              name={selected ? { ios: "checkmark.circle.fill", android: "check_circle" } : { ios: "circle", android: "radio_button_unchecked" }}
              size={22}
              tintColor={selected ? colors.brand : colors.foregroundSubtle}
            />
          </View>
        </GlassSurface>
      )}
    </Pressable>
  );
}

function PhotoStep({
  photo,
  onPick,
  error,
  tips,
}: {
  photo: ProductPhoto | null;
  onPick: (source: "camera" | "library") => void;
  error?: string;
  tips: { icon: SymbolViewProps["name"]; text: string }[];
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <>
      <GlassSurface radius={26} className="overflow-hidden" style={error ? { borderWidth: 1.5, borderColor: colors.danger } : undefined}>
        {photo ? (
          <Image source={{ uri: photo.uri }} style={{ width: "100%", aspectRatio: 1.45 }} contentFit="cover" accessibilityIgnoresInvertColors />
        ) : (
          <View className="items-center justify-center gap-2.5" style={{ aspectRatio: 1.45 }}>
            <SymbolView name={{ ios: "doc.viewfinder", android: "document_scanner" }} size={34} tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.2} className="px-8 text-center font-sans text-[14px] text-foreground-muted">
              {t("market.verify.noPhoto")}
            </Text>
          </View>
        )}
      </GlassSurface>
      {error && <FieldError text={error} />}

      <View className="mt-5 flex-row gap-2.5">
        <PhotoSource icon={{ ios: "camera", android: "photo_camera" }} label={photo ? t("market.verify.retake") : t("market.newProduct.takePhoto")} onPress={() => onPick("camera")} />
        <PhotoSource icon={{ ios: "photo.on.rectangle", android: "photo_library" }} label={t("market.verify.choosePhoto")} onPress={() => onPick("library")} />
      </View>

      <View className="mt-6 gap-3 px-1">
        {tips.map((tip) => (
          <Tip key={tip.text} icon={tip.icon} text={tip.text} />
        ))}
      </View>
      <Private />
    </>
  );
}

function PhotoSource({ icon, label, onPress }: { icon: SymbolViewProps["name"]; label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="flex-1">
      {({ pressed }) => (
        <GlassSurface radius={22} className="items-center gap-2 py-4" elevated={false}>
          <View style={{ opacity: pressed ? 0.6 : 1 }} className="items-center gap-2">
            <SymbolView name={icon} size={22} tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-heading">
              {label}
            </Text>
          </View>
        </GlassSurface>
      )}
    </Pressable>
  );
}

function ReviewPhoto({ uri, label, onPress }: { uri?: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="flex-1 active:opacity-70">
      <View className="overflow-hidden rounded-2xl bg-surface-muted" style={{ aspectRatio: 1.45 }}>
        {uri && <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" accessibilityIgnoresInvertColors />}
      </View>
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-1.5 text-left font-sans text-[12px] text-foreground-muted">
        {label}
      </Text>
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

/** Who sees the photos: said on every step, since they are sensitive. */
function Private() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View className="mt-6 flex-row items-center gap-2 px-1">
      <SymbolView name={{ ios: "lock", android: "lock" }} size={14} tintColor={colors.foregroundMuted} />
      <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
        {t("market.verify.private")}
      </Text>
    </View>
  );
}
