import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Text, View } from "react-native";

import { TextLink } from "@/components/auth/form-bits";
import { FaceModelCard } from "@/components/free-simulation/face-model-card";
import { SegmentedControl } from "@/components/segmented-control";
import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { useFaceModels } from "@/lib/face-models";

const GAP_X = 10;
const GAP_Y = 12;
// Portrait tiles, slightly taller than wide, as in design/choose-model-ui-screen.png.
const CARD_ASPECT = 117 / 110;

type Gender = "female" | "male";

/**
 * The face model choice: the catalogue, the selection (starting from the account's saved face)
 * and the Women/Men tab. `save` stores the selection on the account; it resolves true once the
 * selection is saved, or already was.
 */
export function useFaceModelChoice() {
  const { t } = useTranslation();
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

  const save = async () => {
    if (!selection || saving) return false;
    if (selection === savedId) return true;
    setSaving(true);
    try {
      await api("/api/me/face-model", { method: "PUT", json: { faceModelId: selection } });
      await refresh();
      return true;
    } catch (err) {
      console.error("Saving the face model failed:", err);
      Alert.alert(t("chooseModel.saveError"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { faces, reload, models, savedId, selection, select: setSelectedId, gender, setGender, saving, save };
}

export type FaceModelChoice = ReturnType<typeof useFaceModelChoice>;

/** Women/Men tabs over a three-column grid of faces, with loading and error states. */
export function FaceModelPicker({ choice, width }: { choice: FaceModelChoice; width: number }) {
  const { t } = useTranslation();
  const { faces, reload, models, selection, select, gender, setGender } = choice;
  const visible = models.filter((m) => m.gender === gender);

  const cardWidth = Math.floor((width - GAP_X * 2) / 3);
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
          <View className="flex-row flex-wrap" style={{ columnGap: GAP_X, rowGap: GAP_Y }}>
            {Array.from({ length: 9 }, (_, i) => (
              <View key={i} className="rounded-[15px] bg-surface-muted" style={{ width: cardWidth, height: cardHeight }} />
            ))}
          </View>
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
              <FaceModelCard
                key={model.id}
                imagePath={model.imagePath}
                width={cardWidth}
                height={cardHeight}
                selected={model.id === selection}
                label={t("chooseModel.modelLabel", { number: i + 1 })}
                onPress={() => select(model.id)}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
