import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { TextLink } from "@/components/auth/form-bits";
import { FaceModelCard } from "@/components/free-simulation/face-model-card";
import { FacePreview } from "@/components/free-simulation/face-preview";
import { SegmentedControl } from "@/components/segmented-control";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { FACE_GRID_GAP_X, faceCardWidth, saveFaceModel, useFaceModels } from "@/lib/face-models";
import { useMotion } from "@/theme/motion";

const GAP_X = FACE_GRID_GAP_X;
const GAP_Y = 12;
// Portrait tiles, slightly taller than wide, as in design/choose-model-ui-screen.png.
const CARD_ASPECT = 117 / 110;

type Gender = "female" | "male";

/**
 * The face model choice: the catalogue, the selection (starting from the account's saved face)
 * and the Women/Men tab. `save` puts the selection on the account at once and sends it to the
 * server in the background (the steps that need it wait for it: see faceModelSaved), so the screen
 * can move on without a round trip.
 */
export function useFaceModelChoice() {
  const api = useApi();
  const { state: account, patch } = useAccount();
  const { state: faces, reload } = useFaceModels();

  const savedId = account.status === "ready" ? account.account.faceModelId : null;
  const [selectedId, setSelectedId] = useState<string | null>(savedId);
  const [chosenGender, setGender] = useState<Gender | null>(null);

  const models = faces.status === "ready" ? faces.models : [];
  // A saved face that was since retired from the catalogue no longer counts as a choice.
  const selection = models.some((m) => m.id === selectedId) ? selectedId : null;
  // Open on the tab of the saved face until the user picks a tab.
  const gender = chosenGender ?? models.find((m) => m.id === savedId)?.gender ?? "female";

  const save = () => {
    if (!selection) return false;
    if (selection !== savedId) {
      patch({ faceModelId: selection });
      void saveFaceModel(api, selection);
    }
    return true;
  };

  return { faces, reload, models, savedId, selection, select: setSelectedId, gender, setGender, save };
}

export type FaceModelChoice = ReturnType<typeof useFaceModelChoice>;

/** Women/Men tabs over a three-column grid of faces, with loading and error states. */
export function FaceModelPicker({ choice, width }: { choice: FaceModelChoice; width: number }) {
  const { t } = useTranslation();
  const motion = useMotion();
  const { faces, reload, models, selection, select, gender, setGender } = choice;
  const visible = models.filter((m) => m.gender === gender);
  const [preview, setPreview] = useState<{ imagePath: string; label: string } | null>(null);

  // On the choose-model screen, the size the sign-in preload downloaded (preloadFaceModels).
  const cardWidth = faceCardWidth(width);
  const cardHeight = Math.round(cardWidth * CARD_ASPECT);

  return (
    <View>
      <SegmentedControl
        options={[
          { value: "female", label: t("chooseModel.women") },
          { value: "male", label: t("chooseModel.men") },
        ]}
        value={gender}
        onChange={setGender}
      />

      <View className="mt-[13px]">
        {faces.status === "loading" && (
          <SkeletonGroup label={t("simulationFlow.loading")} className="flex-row flex-wrap" style={{ columnGap: GAP_X, rowGap: GAP_Y }}>
            {Array.from({ length: 9 }, (_, i) => (
              <Skeleton key={i} width={cardWidth} height={cardHeight} radius={15} />
            ))}
          </SkeletonGroup>
        )}

        {faces.status === "error" && (
          <View className="items-center gap-3 py-16">
            <Text className="text-center font-sans text-body-lg text-foreground-muted">{t("chooseModel.loadError")}</Text>
            <TextLink label={t("chooseModel.retry")} onPress={reload} />
          </View>
        )}

        {faces.status === "ready" && (
          <View accessibilityRole="radiogroup" className="flex-row flex-wrap" style={{ columnGap: GAP_X, rowGap: GAP_Y }}>
            {visible.map((model, i) => (
              <Animated.View key={model.id} entering={motion.stagger(i, 160, 45)}>
                <FaceModelCard
                  imagePath={model.imagePath}
                  width={cardWidth}
                  height={cardHeight}
                  selected={model.id === selection}
                  label={t("chooseModel.modelLabel", { number: i + 1 })}
                  onPress={() => select(model.id)}
                  onPreview={() => setPreview({ imagePath: model.imagePath, label: t("chooseModel.modelLabel", { number: i + 1 }) })}
                />
              </Animated.View>
            ))}
          </View>
        )}
      </View>

      <FacePreview imagePath={preview?.imagePath ?? null} label={preview?.label ?? ""} onClose={() => setPreview(null)} />
    </View>
  );
}
