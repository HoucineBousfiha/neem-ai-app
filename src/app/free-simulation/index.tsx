import { Image } from "expo-image";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FaceModelPicker, useFaceModelChoice } from "@/components/free-simulation/face-model-picker";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

const PADDING_X = STEP_PADDING_X;

/** Free simulation, step 1: pick the face the simulation runs on. */
export default function ChooseModel() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const choice = useFaceModelChoice();

  const next = async () => {
    // The skin-profile step shows this face full width: start downloading that size now.
    const path = choice.models.find((m) => m.id === choice.selection)?.imagePath;
    if (path) void Image.prefetch(remoteImages.faceModel(path, viewport.width - PADDING_X * 2));
    if (await choice.save()) router.push("/free-simulation/describe-skin");
  };

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <StepHeader title={t("chooseModel.title")} subtitle={t("chooseModel.subtitle")} />

        <View className="mt-5" style={{ paddingHorizontal: PADDING_X }}>
          <FaceModelPicker choice={choice} width={viewport.width - PADDING_X * 2} />
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: PADDING_X, paddingBottom: insets.bottom + 12, paddingTop: 8 }}>
        <PrimaryButton
          label={t("chooseModel.continue")}
          onPress={next}
          loading={choice.saving}
          disabled={!choice.selection}
        />
      </View>
    </View>
  );
}
