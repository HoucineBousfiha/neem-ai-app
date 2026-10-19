import { useUser } from "@clerk/expo";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Text, View } from "react-native";

import { TextField } from "@/components/auth/text-field";
import { GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { AvatarEditor } from "@/components/profile/avatar-editor";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { saveName, shownName, usePendingProfile } from "@/lib/profile-edits";
import { isPrivateRelayEmail } from "@/lib/user-name";

const MAX_NAME = 50;

/**
 * Edit profile, from the profile page: the photo (choose or remove) and the name. Save goes back at
 * once with the new name already showing; Clerk is updated behind it (instant buttons).
 */
export default function EditProfile() {
  const { t } = useTranslation();
  const { user } = useUser();
  const pending = usePendingProfile();
  const current = shownName(user, pending);
  const [firstName, setFirstName] = useState(current.firstName);
  const [lastName, setLastName] = useState(current.lastName);

  const email = user?.primaryEmailAddress?.emailAddress;
  const first = firstName.trim();
  const last = lastName.trim();
  const changed = first !== current.firstName.trim() || last !== current.lastName.trim();
  const canSave = !!user && first.length > 0 && changed;

  const save = () => {
    if (!user || !canSave) return;
    router.back();
    void saveName(user, first, last).then((ok) => {
      if (!ok) Alert.alert(t("editProfile.nameFailed"));
    });
  };

  return (
    <Subpage
      title={t("editProfile.title")}
      backLabel={t("editProfile.back")}
      footer={<PrimaryButton label={t("editProfile.save")} icon={{ ios: "checkmark", android: "check" }} onPress={save} disabled={!canSave} />}
    >
      <View className="mt-7 items-center">
        <AvatarEditor size={96} />
        <Text maxFontSizeMultiplier={1.3} className="mt-3 text-center font-sans text-[13px] text-foreground-muted">
          {t("editProfile.photoHint")}
        </Text>
      </View>

      <GlassSurface radius={26} className="mt-7 gap-5 p-5">
        <TextField
          label={t("editProfile.firstName")}
          icon={{ ios: "person", android: "person" }}
          value={firstName}
          onChangeText={setFirstName}
          placeholder={t("editProfile.firstNamePlaceholder")}
          autoComplete="given-name"
          textContentType="givenName"
          autoCapitalize="words"
          maxLength={MAX_NAME}
          returnKeyType="next"
        />
        <TextField
          label={t("editProfile.lastName")}
          icon={{ ios: "person.2", android: "group" }}
          value={lastName}
          onChangeText={setLastName}
          placeholder={t("editProfile.lastNamePlaceholder")}
          autoComplete="family-name"
          textContentType="familyName"
          autoCapitalize="words"
          maxLength={MAX_NAME}
          returnKeyType="done"
          onSubmitEditing={save}
        />
      </GlassSurface>

      {email && (
        <View className="mt-5 px-2">
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px] text-foreground-muted">
            {t("editProfile.email")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[15px] text-heading">
            {isPrivateRelayEmail(email) ? t("editProfile.hiddenEmail") : email}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[12px] leading-[17px] text-foreground-muted">
            {t("editProfile.emailHint")}
          </Text>
        </View>
      )}
    </Subpage>
  );
}
