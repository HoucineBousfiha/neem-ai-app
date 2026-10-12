import { router } from "expo-router";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ConcernRow } from "@/components/free-simulation/concern-row";
import { FaceFrame } from "@/components/free-simulation/face-frame";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import {
  STEP_PADDING_X,
  StepHeader,
} from "@/components/free-simulation/step-header";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { useFaceModels } from "@/lib/face-models";
import { STATIC_SKIN_PROFILE } from "@/lib/skin-profile";

// Opened from a link or after a reload there is no history: go to the previous step instead.
const goBack = () =>
  router.canGoBack()
    ? router.back()
    : router.replace("/free-simulation/describe-skin");

// Landscape crop of the portrait, as in design/your-skin-profile-ui-screen.png.
const FACE_ASPECT = 0.54;

/**
 * Free simulation, step 3: the skin profile read from the description, on the chosen face.
 * Static for now (STATIC_SKIN_PROFILE); the parsed profile replaces it in the next iteration.
 */
export default function SkinProfile() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const { state: account } = useAccount();
  const { state: faces } = useFaceModels();

  const faceModelId =
    account.status === "ready" ? account.account.faceModelId : null;
  const face =
    faces.status === "ready"
      ? faces.models.find((m) => m.id === faceModelId)
      : undefined;
  const faceWidth = viewport.width - STEP_PADDING_X * 2;

  return (
    <View className="flex-1 bg-canvas">
      <LeafBackdrop />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: insets.top + 4,
          paddingBottom: 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <StepHeader
          title={t("skinProfile.title")}
          subtitle={t("skinProfile.subtitle")}
          onBack={goBack}
        />

        <View style={{ paddingHorizontal: STEP_PADDING_X }}>
          <View className="mt-4">
            <FaceFrame
              imagePath={face?.imagePath}
              width={faceWidth}
              height={Math.round(faceWidth * FACE_ASPECT)}
              label={t("skinProfile.faceLabel")}
            />
          </View>

          <View className="mt-5 flex-row items-center justify-between">
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.3}
              className="text-left font-sans-semibold text-[21px] leading-[28px] text-heading"
            >
              {t("skinProfile.skinConcerns")}
            </Text>
            {/* The profile comes from the description, so editing means changing the description. */}
            <Pressable
              accessibilityRole="button"
              accessibilityHint={t("skinProfile.editHint")}
              hitSlop={8}
              onPress={goBack}
            >
              {({ pressed }) => (
                <View
                  className={`h-9 items-center justify-center rounded-full px-4 ${GLASS_LITE}`}
                  style={{ opacity: pressed ? 0.7 : 1 }}
                >
                  <Text
                    maxFontSizeMultiplier={1.3}
                    className="font-sans-medium text-[15px] text-heading"
                  >
                    {t("skinProfile.edit")}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>

          <GlassSurface radius={22} className="mt-3 py-1.5">
            {STATIC_SKIN_PROFILE.map((item, i) => (
              <Fragment key={item.concern}>
                {i > 0 && (
                  <View className="mx-4 h-px bg-accent/30 dark:bg-glass-edge/60" />
                )}
                <ConcernRow item={item} index={i} />
              </Fragment>
            ))}
          </GlassSurface>
        </View>
      </ScrollView>

      <View
        style={{
          paddingHorizontal: STEP_PADDING_X,
          paddingBottom: insets.bottom + 12,
          paddingTop: 8,
        }}
      >
        {/* The product scan step is pushed from here once it exists. */}
        <PrimaryButton
          label={t("skinProfile.scanProduct")}
          icon={{ ios: "viewfinder", android: "crop_free" }}
          onPress={() => {}}
        />
      </View>
    </View>
  );
}
