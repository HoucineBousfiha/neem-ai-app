import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useWindowDimensions, View } from "react-native";

import {
  FaceModelPicker,
  useFaceModelChoice,
} from "@/components/free-simulation/face-model-picker";
import { Subpage } from "@/components/menu/subpage";
import {
  SkinProfileCard,
  useEditSkinProfile,
} from "@/components/skin-profile/skin-profile-card";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useCurrentSkinProfile } from "@/lib/simulation-client";

// Subpage content padding (px-6) on each side.
const PADDING_X = 24;

/**
 * Change the face model, opened from the menu (outside the simulation flow). Saving stores it on
 * the account, so the next simulation runs on it. Below the faces, the skin profile: editing it
 * keeps the face, and changing the face keeps the profile (each simulation applies the current
 * profile to the current face).
 */
export default function FaceModel() {
  const { t } = useTranslation();
  const viewport = useWindowDimensions();
  const choice = useFaceModelChoice();
  const skinProfile = useCurrentSkinProfile();
  const editSkinProfile = useEditSkinProfile("/face-model");
  const width = viewport.width - PADDING_X * 2;
  const save = () => {
    if (choice.save()) router.back();
  };

  return (
    <View className="flex-1">
      <Subpage
        title={t("faceModel.title")}
        subtitle={t("faceModel.subtitle")}
        backLabel={t("faceModel.back")}
        footer={
          <PrimaryButton
            label={t("faceModel.save")}
            onPress={save}
            // Nothing to save until a different face is picked.
            disabled={!choice.selection || choice.selection === choice.savedId}
          />
        }
      >
        <View className="mt-6">
          <FaceModelPicker choice={choice} width={width} />
        </View>
        <View className="mt-6">
          <SkinProfileCard state={skinProfile} onEdit={editSkinProfile} />
        </View>
      </Subpage>
    </View>
  );
}
