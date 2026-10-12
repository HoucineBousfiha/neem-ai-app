import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextLink } from "@/components/auth/form-bits";
import { FaceModelCard } from "@/components/free-simulation/face-model-card";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { SegmentedControl } from "@/components/segmented-control";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { useFaceModels } from "@/lib/face-models";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

const PADDING_X = STEP_PADDING_X;
const GAP_X = 10;
const GAP_Y = 12;
// Portrait tiles, slightly taller than wide, as in design/choose-model-ui-screen.png.
const CARD_ASPECT = 117 / 110;

type Gender = "female" | "male";

/** Free simulation, step 1: pick the face the simulation runs on. */
export default function ChooseModel() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const api = useApi();
  const { state: account, refresh } = useAccount();
  const { state: faces, reload } = useFaceModels();

  const savedId = account.status === "ready" ? account.account.faceModelId : null;
  const [selectedId, setSelectedId] = useState<string | null>(savedId);
  const [chosenGender, setGender] = useState<Gender | null>(null);
  const [saving, setSaving] = useState(false);

  const models = faces.status === "ready" ? faces.models : [];
  // A saved face that was since retired from the catalogue no longer counts as a choice.
  const selection = models.some((m) => m.id === selectedId) ? selectedId : null;
  // Open on the tab of the saved face until the user picks a tab.
  const gender = chosenGender ?? models.find((m) => m.id === savedId)?.gender ?? "female";
  const visible = models.filter((m) => m.gender === gender);

  const cardWidth = Math.floor((viewport.width - PADDING_X * 2 - GAP_X * 2) / 3);
  const cardHeight = Math.round(cardWidth * CARD_ASPECT);

  const save = async () => {
    if (!selection || saving) return;
    // The skin-profile step shows this face full width: start downloading that size now.
    const path = models.find((m) => m.id === selection)?.imagePath;
    if (path) void Image.prefetch(remoteImages.faceModel(path, viewport.width - PADDING_X * 2));
    // Coming back to this step without changing the face: nothing to save.
    if (selection === savedId) return router.push("/free-simulation/describe-skin");
    setSaving(true);
    try {
      await api("/api/me/face-model", { method: "PUT", json: { faceModelId: selection } });
      await refresh();
      router.push("/free-simulation/describe-skin");
    } catch (err) {
      console.error("Saving the face model failed:", err);
      Alert.alert(t("chooseModel.saveError"));
    } finally {
      setSaving(false);
    }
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

        <View style={{ paddingHorizontal: PADDING_X }}>
          <View className="mt-5">
            <SegmentedControl
              options={[
                { value: "female", label: t("chooseModel.women") },
                { value: "male", label: t("chooseModel.men") },
              ]}
              value={gender}
              onChange={setGender}
            />
          </View>

          <View className="mt-[13px]">
            {faces.status === "loading" && (
              <View className="flex-row flex-wrap" style={{ columnGap: GAP_X, rowGap: GAP_Y }}>
                {Array.from({ length: 9 }, (_, i) => (
                  <View
                    key={i}
                    className="rounded-[15px] bg-surface-muted"
                    style={{ width: cardWidth, height: cardHeight }}
                  />
                ))}
              </View>
            )}

            {faces.status === "error" && (
              <View className="items-center gap-3 py-16">
                <Text className="text-center font-sans text-body-lg text-foreground-muted">
                  {t("chooseModel.loadError")}
                </Text>
                <TextLink label={t("chooseModel.retry")} onPress={reload} />
              </View>
            )}

            {faces.status === "ready" && (
              <View accessibilityRole="radiogroup" className="flex-row flex-wrap" style={{ columnGap: GAP_X, rowGap: GAP_Y }}>
                {visible.map((model, i) => (
                  <FaceModelCard
                    key={model.id}
                    imagePath={model.imagePath}
                    width={cardWidth}
                    height={cardHeight}
                    selected={model.id === selection}
                    label={t("chooseModel.modelLabel", { number: i + 1 })}
                    onPress={() => setSelectedId(model.id)}
                  />
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: PADDING_X, paddingBottom: insets.bottom + 12, paddingTop: 8 }}>
        <PrimaryButton label={t("chooseModel.continue")} onPress={save} loading={saving} disabled={!selection} />
      </View>
    </View>
  );
}
