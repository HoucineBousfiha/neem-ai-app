import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, type TextInputProps } from "react-native";

import { TextField } from "@/components/auth/text-field";
import { useThemeColors } from "@/theme/colors";

type Props = Omit<TextInputProps, "secureTextEntry"> & { label: string };

/** Password input with a show/hide toggle. */
export function PasswordField({ label, ...input }: Props) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      label={label}
      icon={{ ios: "lock", android: "lock" }}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      {...input}
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(visible ? "emailAuth.hidePassword" : "emailAuth.showPassword")}
          hitSlop={10}
          onPress={() => setVisible((v) => !v)}
        >
          <SymbolView
            name={visible ? { ios: "eye.slash", android: "visibility_off" } : { ios: "eye", android: "visibility" }}
            size={18}
            tintColor={colors.foregroundMuted}
          />
        </Pressable>
      }
    />
  );
}
