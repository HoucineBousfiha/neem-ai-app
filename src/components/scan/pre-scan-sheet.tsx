import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/glass/glass-surface";
import { SkinProfileCard, useEditSkinProfile } from "@/components/skin-profile/skin-profile-card";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { useFaceModels } from "@/lib/face-models";
import { remoteImages } from "@/lib/remote-images";
import type { useCurrentSkinProfile } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

const FACE = 64;

/**
 * "Ready to scan", a bottom sheet over the Scan tab's camera: the face (with the user's skin once
 * it's made) and the skin profile the next simulation will use, each changeable from here
 * ("Change" opens the face models, "Edit" the profile; both come back to this sheet). OK closes it
 * and the camera is ready; "Don't show this again" skips it on later scans.
 */
export function PreScanSheet({
  profile,
  onDone,
}: {
  profile: ReturnType<typeof useCurrentSkinProfile>;
  /** OK (or a tap outside): `skipNextTime` when "Don't show this again" is ticked. */
  onDone: (skipNextTime: boolean) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { state: account } = useAccount();
  const { state: faces } = useFaceModels();
  const editSkinProfile = useEditSkinProfile("/scan-product");
  const [skip, setSkip] = useState(false);

  // Android back closes the sheet (the camera stays).
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onDone(skip);
      return true;
    });
    return () => sub.remove();
  }, [onDone, skip]);

  const faceModelId = account.status === "ready" ? account.account.faceModelId : null;
  const model = faces.status === "ready" ? faces.models.find((m) => m.id === faceModelId) : undefined;
  // The face with the user's skin when it's ready (signed: cached under its path), else the model.
  const current = profile.status === "ready" ? profile.profile : null;
  const personalized = current?.face?.status === "ready" && current.face.url ? current.face.url : null;
  const source = personalized
    ? { uri: personalized, cacheKey: personalized.split("?")[0] }
    : model
      ? { uri: remoteImages.faceModel(model.imagePath, FACE * 1.6) }
      : null;

  return (
    <View style={{ position: "absolute", inset: 0, zIndex: 50 }} accessibilityViewIsModal>
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(200)}
        exiting={reduceMotion ? undefined : FadeOut.duration(180)}
        style={{ position: "absolute", inset: 0, backgroundColor: colors.scrim }}
      >
        <Pressable accessibilityRole="button" accessibilityLabel={t("simulation.ok")} style={{ flex: 1 }} onPress={() => onDone(skip)} />
      </Animated.View>

      <Animated.View
        entering={reduceMotion ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
        exiting={reduceMotion ? undefined : SlideOutDown.duration(220)}
        style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8, maxHeight: viewport.height - insets.top - 24 }}
      >
        <View
          className="rounded-[30px] border border-glass-edge/80 pb-5 pt-3 dark:border-glass-edge/15"
          style={{
            backgroundColor: colors.glassSolid,
            boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
          }}
        >
          <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-foreground-subtle/40" />

          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerClassName="px-5">
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[24px] leading-[30px] text-heading">
              {t("preScan.title")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
              {t("preScan.subtitle")}
            </Text>

            {/* The face the simulation runs on, and the way to change it. */}
            <GlassSurface radius={22} elevated={false} className="mt-4 flex-row items-center gap-3.5 px-3.5 py-3">
              <View className="overflow-hidden rounded-[18px] bg-surface-muted" style={{ width: FACE, height: FACE }}>
                {source && (
                  <Image
                    source={source}
                    accessibilityLabel={t(personalized ? "skinProfile.yourSkinLabel" : "preScan.faceLabel")}
                    style={{ width: FACE, height: FACE }}
                    contentFit="cover"
                    contentPosition={{ top: "18%", left: "50%" }}
                    transition={200}
                    cachePolicy="memory-disk"
                  />
                )}
              </View>
              <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-semibold text-[16px] text-heading">
                {t("preScan.faceLabel")}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityHint={t("preScan.changeFaceHint")}
                onPress={() => router.push("/face-model")}
                hitSlop={6}
              >
                {({ pressed }) => (
                  <View className="h-9 flex-row items-center gap-1.5 rounded-full bg-accent/25 px-3.5 dark:bg-accent/40" style={{ opacity: pressed ? 0.7 : 1 }}>
                    <SymbolView name={{ ios: "arrow.triangle.2.circlepath", android: "sync" }} size={13} tintColor={colors.mark} />
                    <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[14px] text-heading">
                      {t("preScan.changeFace")}
                    </Text>
                  </View>
                )}
              </Pressable>
            </GlassSurface>

            <View className="mt-3">
              <SkinProfileCard state={profile} onEdit={editSkinProfile} />
            </View>

            {/* Don't show this again: the camera opens straight away on later scans. */}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: skip }}
              onPress={() => setSkip((on) => !on)}
              className="mt-4 flex-row items-center gap-2.5 self-start py-1"
              hitSlop={6}
            >
              <View
                className={`h-[22px] w-[22px] items-center justify-center rounded-[7px] border-[1.5px] ${
                  skip ? "border-brand bg-brand dark:border-mark dark:bg-mark" : "border-foreground/30"
                }`}
              >
                {skip && <SymbolView name={{ ios: "checkmark", android: "check" }} size={12} weight="bold" tintColor={colors.onBrand} />}
              </View>
              <Text maxFontSizeMultiplier={1.3} className="font-sans text-[14px] text-foreground">
                {t("preScan.dontShowAgain")}
              </Text>
            </Pressable>

            <View className="mt-4">
              <PrimaryButton label={t("simulation.ok")} onPress={() => onDone(skip)} />
            </View>
          </ScrollView>
        </View>
      </Animated.View>
    </View>
  );
}
