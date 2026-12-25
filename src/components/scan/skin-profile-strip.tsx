import { Image } from "@/components/app-image";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { FacePreview, PreviewEyeButton } from "@/components/free-simulation/face-preview";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { useEditSkinProfile } from "@/components/skin-profile/skin-profile-card";
import { useAccount } from "@/lib/account";
import { useFaceModels } from "@/lib/face-models";
import { remoteImages } from "@/lib/remote-images";
import type { useCurrentSkinProfile } from "@/lib/simulation-client";

const FACE = 50;

/**
 * The face the next simulation runs on: the user's face with their skin once it's made (signed,
 * cached under its path), else the face model's own photo. `personalized` says which it is.
 */
export function useScanFace(profile: ReturnType<typeof useCurrentSkinProfile>, size: number) {
  const { state: account } = useAccount();
  const { state: faces } = useFaceModels();
  const faceModelId = account.status === "ready" ? account.account.faceModelId : null;
  const model = faces.status === "ready" ? faces.models.find((m) => m.id === faceModelId) : undefined;
  const current = profile.status === "ready" ? profile.profile : null;
  const personalized = current?.face?.status === "ready" && current.face.url ? current.face.url : null;
  // The photo the skin is drawn on (without Plus, the free simulation's face), else the account's.
  const modelPath = current?.face?.originalPath ?? model?.imagePath ?? null;
  const source = personalized
    ? { uri: personalized, cacheKey: personalized.split("?")[0] }
    : modelPath
      ? { uri: remoteImages.faceModel(modelPath, size * 1.6) }
      : null;
  // For the full portrait: the user's face as signed, or the face model's photo (sized by the preview).
  const full = personalized ? source : null;
  return { source, personalized: !!personalized, full, modelPath };
}

/**
 * Floats over the Scan tab's camera, just above its controls: the face and the skin the scan will
 * be simulated on (the user's own words, or the concerns read from them), with "Update" to describe
 * the skin again (the editor comes back to the camera). Tapping the face (or its eye) opens the
 * whole portrait. Shows nothing until the profile is loaded.
 */
export function SkinProfileStrip({ profile }: { profile: ReturnType<typeof useCurrentSkinProfile> }) {
  const { t } = useTranslation();
  const { source, personalized, full, modelPath } = useScanFace(profile, FACE);
  const [previewing, setPreviewing] = useState(false);
  const editSkinProfile = useEditSkinProfile("/scan-product");
  const current = profile.status === "ready" ? profile.profile : null;
  if (!current) return null;

  const concerns = current.concerns.map((c) => t(`skinConcerns.${c.concern}`)).join(" · ");
  const description = current.description?.trim() || concerns;
  const faceLabel = t(personalized ? "skinProfile.yourSkinLabel" : "preScan.faceLabel");
  const canPreview = !!(full || modelPath);

  return (
    <GlassSurface tone="photo" radius={16} className="flex-row items-center gap-3 py-2.5 pe-2.5 ps-2.5">
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={faceLabel}
          accessibilityHint={t("scanProduct.viewFaceHint")}
          disabled={!canPreview}
          onPress={() => setPreviewing(true)}
        >
          {({ pressed }) => (
            <View className="overflow-hidden rounded-[18px] bg-surface-muted" style={{ width: FACE, height: FACE, opacity: pressed ? 0.8 : 1 }}>
              {source && (
                <Image
                  source={source}
                  style={{ width: FACE, height: FACE }}
                  contentFit="cover"
                  // Head and shoulders of the portrait, centered on the face.
                  contentPosition={{ top: "18%", left: "50%" }}
                  transition={200}
                  cachePolicy="memory-disk"
                />
              )}
            </View>
          )}
        </Pressable>
        {canPreview && (
          // Says the face opens: tucked over its lower end corner.
          <View className="absolute -bottom-1 -end-1">
            <PreviewEyeButton size={22} label={t("scanProduct.viewFace")} onPress={() => setPreviewing(true)} />
          </View>
        )}
      </View>
      <View className="flex-1" accessible accessibilityLabel={`${t("scanProduct.yourSkin")}. ${description}`}>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans-semibold text-[14px] text-heading">
          {t("scanProduct.yourSkin")}
        </Text>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="mt-0.5 text-left font-sans text-[12.5px] leading-[17px] text-foreground-muted">
          {description}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityHint={t("scanProduct.updateSkinHint")} hitSlop={6} onPress={editSkinProfile}>
        {({ pressed }) => (
          <View className={`h-9 items-center justify-center rounded-full px-3.5 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans-medium text-[13px] text-heading">
              {t("scanProduct.updateSkin")}
            </Text>
          </View>
        )}
      </Pressable>
      <FacePreview
        source={previewing ? full : null}
        imagePath={previewing && !full ? modelPath : null}
        label={faceLabel}
        onClose={() => setPreviewing(false)}
      />
    </GlassSurface>
  );
}
