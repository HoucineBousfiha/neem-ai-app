import { useUser } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, TextInput, View } from "react-native";

import { TextLink } from "@/components/auth/form-bits";
import { ConcernChip } from "@/components/free-simulation/concern-chip";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { displayFullName } from "@/lib/user-name";
import { reportProblem } from "@/lib/support";
import { useThemeColors } from "@/theme/colors";

const TOPICS = ["account", "scan", "simulation", "routine", "billing", "other"] as const;
type Topic = (typeof TOPICS)[number];

const MIN_MESSAGE = 10;
const MAX_MESSAGE = 2000;

/** Base64 (from the image picker) to bytes for a Sentry attachment. */
function bytesOf(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Report a problem, from the menu: a topic, what happened, and an optional screenshot, sent to the
 * Neem team as Sentry user feedback (with the device, the app version and, when there is one, the
 * session replay). Send goes back at once; the SDK delivers it, offline too (instant buttons).
 */
export default function ReportProblem() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { user } = useUser();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [message, setMessage] = useState("");
  const [screenshot, setScreenshot] = useState<{ uri: string; base64: string } | null>(null);
  const [focused, setFocused] = useState(false);

  const text = message.trim();
  const canSend = topic !== null && text.length >= MIN_MESSAGE;

  const pickScreenshot = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, base64: true });
      const asset = result.canceled ? null : result.assets[0];
      if (asset?.base64) setScreenshot({ uri: asset.uri, base64: asset.base64 });
    } catch (err) {
      console.warn("Choosing a screenshot failed:", err);
    }
  };

  const send = () => {
    if (!canSend || !topic) return;
    Sentry.captureFeedback(
      {
        message: text,
        name: displayFullName(user) ?? undefined,
        email: user?.primaryEmailAddress?.emailAddress,
        source: "report-problem",
        tags: { "feedback.topic": topic, area: topic === "billing" ? "billing" : "feedback" },
      },
      {
        includeReplay: true,
        attachments: screenshot ? [{ filename: "screenshot.jpg", data: bytesOf(screenshot.base64), contentType: "image/jpeg" }] : undefined,
      },
    );
    router.back();
    Alert.alert(t("report.sentTitle"), t("report.sentBody"));
  };

  return (
    <Subpage
      title={t("report.title")}
      subtitle={t("report.subtitle")}
      backLabel={t("report.back")}
      footer={<PrimaryButton label={t("report.send")} icon={{ ios: "paperplane", android: "send" }} onPress={send} disabled={!canSend} />}
    >
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} className="mt-7 px-2 text-left font-sans-semibold text-[17px] text-heading">
        {t("report.topic")}
      </Text>
      <View className="mt-3 flex-row flex-wrap gap-x-2 gap-y-[10px]">
        {TOPICS.map((key) => (
          <View key={key} className="max-w-full grow">
            <ConcernChip label={t(`report.topics.${key}`)} selected={topic === key} onPress={() => setTopic(key)} />
          </View>
        ))}
      </View>

      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} className="mt-7 px-2 text-left font-sans-semibold text-[17px] text-heading">
        {t("report.whatHappened")}
      </Text>
      <GlassSurface radius={20} className="mt-3 h-[160px]">
        {focused && <View pointerEvents="none" className="absolute inset-0 rounded-[20px] border-[1.5px] border-brand dark:border-mark" />}
        <TextInput
          accessibilityLabel={t("report.whatHappened")}
          value={message}
          onChangeText={setMessage}
          placeholder={t("report.placeholder")}
          placeholderTextColor={colors.foregroundMuted}
          multiline
          maxLength={MAX_MESSAGE}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={colors.mark}
          cursorColor={colors.mark}
          textAlignVertical="top"
          maxFontSizeMultiplier={1.3}
          className="flex-1 p-4 text-left font-sans text-[16px] leading-[23px] text-foreground"
        />
      </GlassSurface>

      {/* Optional screenshot: the picked image, with a way to remove it. */}
      <View className="mt-4 flex-row items-center gap-3">
        {screenshot ? (
          <>
            <Image source={screenshot.uri} style={{ width: 56, height: 56, borderRadius: 12 }} contentFit="cover" />
            <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] text-foreground">
              {t("report.screenshotAdded")}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t("report.removeScreenshot")} hitSlop={8} onPress={() => setScreenshot(null)}>
              <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel" }} size={22} tintColor={colors.foregroundMuted} />
            </Pressable>
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => void pickScreenshot()}>
            {({ pressed }) => (
              <View className={`h-10 flex-row items-center gap-2 rounded-full px-4 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
                <SymbolView name={{ ios: "photo.badge.plus", android: "add_photo_alternate" }} size={16} tintColor={colors.mark} />
                <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[14px] text-heading">
                  {t("report.addScreenshot")}
                </Text>
              </View>
            )}
          </Pressable>
        )}
      </View>

      <Text maxFontSizeMultiplier={1.3} className="mt-5 px-2 text-left font-sans text-[12px] leading-[17px] text-foreground-muted">
        {t("report.privacyNote")}
      </Text>
      <View className="mt-3 items-start px-2">
        <TextLink label={t("report.emailInstead")} onPress={() => void reportProblem(user?.id, t("menu.reportSubject"), t("menu.reportPrompt"))} />
      </View>
    </Subpage>
  );
}
