import { useUser } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { Image } from "@/components/app-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { TextLink } from "@/components/auth/form-bits";
import { ConcernChip } from "@/components/free-simulation/concern-chip";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { type AiReportSubject, isAiReportSubject } from "@/lib/ai-report";
import { useApi } from "@/lib/api";
import { PRODUCT_REPORT_ISSUES, type ProductReportIssue } from "@/lib/product-analysis";
import { isUuid } from "@/lib/routine-schedule";
import { reportScan } from "@/lib/simulation-client";
import { displayFullName } from "@/lib/user-name";
import { reportProblem } from "@/lib/support";
import { TextInput } from "@/components/text-input";
import { useThemeColors } from "@/theme/colors";

const TOPICS = ["account", "scan", "simulation", "routine", "billing", "other"] as const;
type Topic = (typeof TOPICS)[number];

// AI content reported from where it's shown: what can be wrong with each (offensive content is always
// one of them, as the app stores ask for generative AI).
const ISSUES = {
  simulation: ["face", "change", "quality", "offensive", "other"],
  summary: ["inaccurate", "offensive", "harmful", "other"],
  profile: ["inaccurate", "face", "offensive", "other"],
  product: PRODUCT_REPORT_ISSUES,
  relevance: ["inaccurate", "harmful", "offensive", "other"],
  assistant: ["inaccurate", "harmful", "offensive", "other"],
} as const satisfies Record<AiReportSubject, readonly string[]>;
type Issue = (typeof ISSUES)[AiReportSubject][number];
// The general topic each report files under, and the tag that holds its id.
const SUBJECT_TOPIC: Record<AiReportSubject, string> = {
  simulation: "simulation",
  summary: "simulation",
  profile: "skin_profile",
  product: "scan",
  relevance: "simulation",
  assistant: "assistant",
};
const SUBJECT_ID_TAG: Record<AiReportSubject, string> = {
  simulation: "simulation.id",
  summary: "simulation.id",
  profile: "profile.id",
  product: "scan.id",
  relevance: "scan.id",
  assistant: "assistant.message_id",
};
const SUBJECT_ICON: Record<AiReportSubject, SymbolViewProps["name"]> = {
  simulation: { ios: "sparkles", android: "auto_awesome" },
  summary: { ios: "text.alignleft", android: "notes" },
  profile: { ios: "face.smiling", android: "face" },
  product: { ios: "text.viewfinder", android: "document_scanner" },
  relevance: { ios: "chart.bar", android: "bar_chart" },
  assistant: { ios: "bubble.left", android: "chat_bubble_outline" },
};
const SIMULATION_DAYS = ["0", "30", "60", "90"];

const MIN_MESSAGE = 10;
const MAX_MESSAGE = 2000;

/** Base64 (from the image picker) to bytes for a Sentry attachment. */
function bytesOf(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Text as UTF-8 bytes, for a Sentry attachment. */
const utf8 = (text: string) => new TextEncoder().encode(text);

/**
 * Report a problem, from the menu: a topic, what happened, and an optional screenshot, sent to the
 * Neem team as Sentry user feedback (with the device, the app version and, when there is one, the
 * session replay). Send goes back at once; the SDK delivers it, offline too (instant buttons).
 *
 * About AI-generated content (a simulation, its summary, a skin profile, a product analysis, a
 * relevance result, an assistant reply; see lib/ai-report): it shows what's reported, asks what's
 * wrong instead of the topic (a choice is enough, the description is optional), and tags the feedback
 * `ai.report`, `ai.issue` and the content's id (`simulation.id`, `profile.id`, `scan.id`,
 * `assistant.message_id`), so it's found in Sentry and looked up in the database. An assistant
 * reply's text is attached, since only the user's account holds it.
 */
export default function ReportProblem() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { user } = useUser();
  const api = useApi();
  const params = useLocalSearchParams<{ about?: string; id?: string; day?: string; product?: string; content?: string }>();
  // Only a known subject with a well-formed id counts: anything else is the general form.
  const subject =
    isAiReportSubject(params.about) && isUuid(params.id)
      ? {
          about: params.about,
          id: params.id,
          day: params.day && SIMULATION_DAYS.includes(params.day) ? params.day : null,
          label: params.product?.trim() || null,
          content: params.content?.trim() || null,
        }
      : null;
  const [issue, setIssue] = useState<Issue | null>(null);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [message, setMessage] = useState("");
  const [screenshot, setScreenshot] = useState<{ uri: string; base64: string } | null>(null);
  const [focused, setFocused] = useState(false);

  const text = message.trim();
  const canSend = subject ? issue !== null : topic !== null && text.length >= MIN_MESSAGE;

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
    if (!canSend) return;
    const attachments = [
      ...(screenshot ? [{ filename: "screenshot.jpg", data: bytesOf(screenshot.base64), contentType: "image/jpeg" }] : []),
      ...(subject?.content ? [{ filename: "reported-content.txt", data: utf8(subject.content), contentType: "text/plain" }] : []),
    ];
    Sentry.captureFeedback(
      {
        // The issue stands in for a description the user chose not to write.
        message: text || (subject && issue ? `[${subject.about}] ${t(`report.aiIssues.${issue}`)}` : text),
        name: displayFullName(user) ?? undefined,
        email: user?.primaryEmailAddress?.emailAddress,
        source: subject ? `report-${subject.about}` : "report-problem",
        tags: subject
          ? {
              // What was reported, what's wrong and its id: searchable in Sentry, and the id finds it in the database.
              "feedback.topic": SUBJECT_TOPIC[subject.about],
              area: "ai_content",
              "ai.report": subject.about,
              "ai.issue": issue ?? "other",
              [SUBJECT_ID_TAG[subject.about]]: subject.id,
              ...(subject.day && { "simulation.day": subject.day }),
            }
          : { "feedback.topic": topic ?? "other", area: topic === "billing" ? "billing" : "feedback" },
      },
      { includeReplay: true, attachments: attachments.length ? attachments : undefined },
    );
    // A shared product with a wrong analysis is held back from other people until it's checked.
    if (subject?.about === "product" && issue) void reportScan(api, subject.id, { issue: issue as ProductReportIssue, note: text });
    router.back();
    alerts.success({ title: t("report.sentTitle"), message: t("report.sentBody") });
  };

  return (
    <Subpage
      title={subject ? t(`report.aiTitle.${subject.about}`) : t("report.title")}
      subtitle={subject ? t("report.aiSubtitle") : t("report.subtitle")}
      backLabel={t("report.back")}
      footer={<PrimaryButton label={t("report.send")} onPress={send} disabled={!canSend} />}
    >
      {subject ? (
        <>
          {/* What the report is about. */}
          <View className={`mt-6 flex-row items-center gap-3 rounded-[20px] px-4 py-3 ${GLASS_LITE}`}>
            <View className="h-10 w-10 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/40">
              <SymbolView name={SUBJECT_ICON[subject.about]} size={18} tintColor={colors.mark} />
            </View>
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[12px] text-foreground-muted">
                {t(`report.aiAbout.${subject.about}`)}
              </Text>
              {subject.content ? (
                <Text maxFontSizeMultiplier={1.2} numberOfLines={3} className="mt-0.5 text-left font-sans text-[14px] italic leading-[19px] text-heading">
                  {subject.content}
                </Text>
              ) : (
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-left font-sans-semibold text-[17px] leading-[22px] text-heading">
                  {[subject.label, subject.day && t("report.simulationDay", { day: subject.day })].filter(Boolean).join(" · ") ||
                    t(`report.aiAbout.${subject.about}`)}
                </Text>
              )}
            </View>
          </View>

          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} className="mt-7 px-2 text-left font-sans-semibold text-[17px] text-heading">
            {t("report.simulationIssue")}
          </Text>
          <View className="mt-3 flex-row flex-wrap gap-x-2 gap-y-[10px]">
            {ISSUES[subject.about].map((key) => (
              <View key={key} className="max-w-full grow">
                <ConcernChip label={t(`report.aiIssues.${key}`)} selected={issue === key} onPress={() => setIssue(key)} />
              </View>
            ))}
          </View>
        </>
      ) : (
        <>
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
        </>
      )}

      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} className="mt-7 px-2 text-left font-sans-semibold text-[17px] text-heading">
        {subject ? t("report.anythingToAdd") : t("report.whatHappened")}
      </Text>
      <GlassSurface radius={16} className="mt-3 h-[160px]">
        {focused && <View pointerEvents="none" className="absolute inset-0 rounded-[20px] border-[1.5px] border-brand dark:border-mark" />}
        <TextInput
          accessibilityLabel={t("report.whatHappened")}
          value={message}
          onChangeText={setMessage}
          placeholder={subject ? t("report.aiPlaceholder") : t("report.placeholder")}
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
                <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[14px] text-heading">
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
        <TextLink
          label={t("report.emailInstead")}
          onPress={() =>
            void reportProblem(
              user?.id,
              t("menu.reportSubject"),
              // The email carries what's reported too, like the in-app report.
              subject
                ? `${t("menu.reportPrompt")}\n\n\nReported (${subject.about}): ${subject.id}${subject.day ? ` (day ${subject.day})` : ""}`
                : t("menu.reportPrompt"),
            )
          }
        />
      </View>
    </Subpage>
  );
}
