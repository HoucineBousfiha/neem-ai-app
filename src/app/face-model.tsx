import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useWindowDimensions, View } from "react-native";

import { FacePlusSheet } from "@/components/face-model/face-plus-sheet";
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
import { faceCardWidth } from "@/lib/face-models";
import { usePlus } from "@/lib/purchases";
import { useCurrentSkinProfile } from "@/lib/simulation-client";

// Subpage content padding (px-6) on each side.
const PADDING_X = 24;

/**
 * Change the face model, opened from the menu (outside the simulation flow). Saving stores it on
 * the account, so the next simulation runs on it. Below the faces, the skin profile: editing it
 * keeps the face, and changing the face keeps the profile (each simulation applies the current
 * profile to the current face). Without Plus, once the skin is described, the face stays the one it
 * was described on (the free simulation's): saving another face offers Neem Plus instead, since
 * showing the skin on a new face is a new AI edit.
 */
export default function FaceModel() {
  const { t } = useTranslation();
  const viewport = useWindowDimensions();
  const choice = useFaceModelChoice();
  const skinProfile = useCurrentSkinProfile();
  const editSkinProfile = useEditSkinProfile("/face-model");
  const plus = usePlus();
  const [offeringPlus, setOfferingPlus] = useState(false);
  const width = viewport.width - PADDING_X * 2;
  const chosen = choice.models.find((m) => m.id === choice.selection);
  // Until the profile is known, assume there is one (the server refuses the change anyway).
  const described = !(skinProfile.status === "ready" && skinProfile.profile === null);

  const save = () => {
    if (!plus && described) return setOfferingPlus(true);
    if (choice.save()) router.back();
  };

  const keepFace = () => {
    setOfferingPlus(false);
    choice.select(choice.savedId);
  };

  const upgrade = () => {
    // The pick stays: back from the paywall with Plus, Save goes through.
    setOfferingPlus(false);
    router.push("/paywall");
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
      {offeringPlus && chosen && (
        <FacePlusSheet imagePath={chosen.imagePath} imageWidth={faceCardWidth(width)} onUpgrade={upgrade} onClose={keepFace} />
      )}
    </View>
  );
}
