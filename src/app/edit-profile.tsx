import { useUser } from "@clerk/expo";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SymbolView } from "expo-symbols";
import { I18nManager, Pressable, Text, View } from "react-native";

import { TextField } from "@/components/auth/text-field";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { AvatarEditor } from "@/components/profile/avatar-editor";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { saveName, shownName, usePendingProfile } from "@/lib/profile-edits";
import { isPrivateRelayEmail } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";

const MAX_NAME = 50;

/**
 * Edit profile, from the profile page: the photo (choose or remove) and the name. Save goes back at
 * once with the new name already showing; Clerk is updated behind it (instant buttons).
 */
export default function EditProfile() {
  const { t } = useTranslation();
  const { user } = useUser();
  const colors = useThemeColors();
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
      if (!ok) alerts.error(t("editProfile.nameFailed"));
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

      {/* Email accounts sign in with a password: change it here (Apple and Google accounts have none). */}
      {user?.passwordEnabled && (
        <View className="mt-6">
          <Text maxFontSizeMultiplier={1.3} className="px-2 text-left font-sans-medium text-[13px] text-foreground-muted">
            {t("editProfile.passwordTitle")}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityHint={t("editProfile.changePasswordHint")}
            onPress={() => router.push("/change-password")}
            className={`mt-2 flex-row items-center gap-3 rounded-[22px] px-4 py-4 ${GLASS_LITE}`}
          >
            {({ pressed }) => (
              <>
                <SymbolView name={{ ios: "key", android: "key" }} size={18} tintColor={colors.heading} />
                <View className="flex-1" style={{ opacity: pressed ? 0.7 : 1 }}>
                  <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[15px] text-heading">
                    {t("editProfile.changePassword")}
                  </Text>
                  <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[12px] leading-[17px] text-foreground-muted">
                    {t("editProfile.changePasswordHint")}
                  </Text>
                </View>
                <SymbolView
                  name={{ ios: "chevron.right", android: "chevron_right" }}
                  size={14}
                  tintColor={colors.foregroundMuted}
                  style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
                />
              </>
            )}
          </Pressable>
        </View>
      )}
    </Subpage>
  );
}
