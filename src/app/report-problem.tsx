import { useUser } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { randomUUID } from "expo-crypto";
import { Image } from "@/components/app-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, Text, View } from "react-native";

import { TextLink } from "@/components/auth/form-bits";
import { ConcernChip } from "@/components/free-simulation/concern-chip";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { noteReportedReview, type ReportTarget, sendReport } from "@/lib/report";
import { displayFullName } from "@/lib/user-name";
import { appVersion, reportProblem } from "@/lib/support";
import { isMarketLocale, isPublicReport, isReportKind, parseReport, REPORT_ISSUES, REPORT_NOTE_MAX, type ReportIssue, reportReady, reportTags } from "@/shared/marketplace";
import { TextInput } from "@/components/text-input";
import { useThemeColors } from "@/theme/colors";

const SUBJECT_ICON: Record<ReportTarget["kind"], SymbolViewProps["name"]> = {
  product: { ios: "shippingbox", android: "package_2" },
  shop: { ios: "storefront", android: "storefront" },
  chat: { ios: "bubble.left.and.bubble.right", android: "forum" },
  message: { ios: "bubble.left.and.bubble.right", android: "forum" },
  review: { ios: "star", android: "star" },
  simulation: { ios: "sparkles", android: "auto_awesome" },
  summary: { ios: "text.alignleft", android: "notes" },
  profile: { ios: "face.smiling", android: "face" },
  analysis: { ios: "text.viewfinder", android: "document_scanner" },
  relevance: { ios: "chart.bar", android: "bar_chart" },
  assistant: { ios: "bubble.left", android: "chat_bubble_outline" },
};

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
 * Report a problem (PLAN.md 7.11). From Settings: a topic and what happened. About something seen in
 * the app (a product, a shop, a review, an AI result; `openReport` in lib/report): it shows what's
 * reported and asks what's wrong with it; a reason is enough. With or without an account.
 *
 * Send goes back at once. The report goes to Sentry as user feedback, with what only the phone has
 * (device, app version, screenshot, session replay; the SDK delivers it later when offline), and to
 * Neem's own list, which the admin dashboard reads. Both carry the same id (`report.id`).
 */
export default function ReportProblem() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const { user } = useUser();
  const api = useApi();
  const params = useLocalSearchParams<{ kind?: string; subject?: string; day?: string; label?: string; content?: string }>();
  const [id] = useState(randomUUID);
  const [issue, setIssue] = useState<ReportIssue | null>(null);
  const [message, setMessage] = useState("");
  const [screenshot, setScreenshot] = useState<{ uri: string; base64: string } | null>(null);
  const [focused, setFocused] = useState(false);

  const text = message.trim();
  const draft = (kind: string | undefined, reason: ReportIssue | null) =>
    parseReport({
      id,
      kind,
      subject: params.subject,
      issue: reason,
      note: text,
      day: params.day === undefined ? null : Number(params.day),
      locale: isMarketLocale(i18n.language) ? i18n.language : "en",
      platform: Platform.OS,
      appVersion,
      inSentry: true,
    });
  // Only a known kind with a well-formed id counts: anything else is the general form.
  const about = isReportKind(params.kind) && params.kind !== "general" && draft(params.kind, "other") ? params.kind : null;
  const kind = about ?? "general";
  const label = params.label?.trim() || null;
  const content = params.content?.trim() || null;
  const day = about && params.day ? params.day : null;
  const canSend = reportReady(kind, issue, message);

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
    const report = canSend ? draft(kind, issue) : null;
    if (!report) return;
    const attachments = [
      ...(screenshot ? [{ filename: "screenshot.jpg", data: bytesOf(screenshot.base64), contentType: "image/jpeg" }] : []),
      ...(content ? [{ filename: "reported-content.txt", data: utf8(content), contentType: "text/plain" }] : []),
    ];
    Sentry.captureFeedback(
      {
        // The reason stands in for a description the person chose not to write.
        message: report.note ?? `[${report.kind}] ${report.issue}`,
        name: displayFullName(user) ?? undefined,
        email: user?.primaryEmailAddress?.emailAddress,
        source: `report-${report.kind}`,
        tags: reportTags(report),
      },
      { includeReplay: true, attachments: attachments.length ? attachments : undefined },
    );
    void sendReport(api, report);
    if (report.kind === "review" && report.subject) noteReportedReview(report.subject);
    router.back();
    alerts.success({ title: t("report.sentTitle"), message: t("report.sentBody") });
  };

  return (
    <Subpage
      title={about ? t(`report.titles.${about}`) : t("report.title")}
      subtitle={about ? t("report.contentSubtitle") : t("report.subtitle")}
      backLabel={t("report.back")}
      footer={<PrimaryButton label={t("report.send")} onPress={send} disabled={!canSend} />}
    >
      {about && (
        // What the report is about.
        <View className={`mt-6 flex-row items-center gap-3 rounded-[20px] px-4 py-3 ${GLASS_LITE}`}>
          <View className="h-10 w-10 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/40">
            <SymbolView name={SUBJECT_ICON[about]} size={18} tintColor={colors.mark} />
          </View>
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-left font-sans-semibold text-[12px] text-foreground-muted">
              {[t(`report.about.${about}`), content && label].filter(Boolean).join(" · ")}
            </Text>
            {content ? (
              <Text maxFontSizeMultiplier={1.2} numberOfLines={3} className="mt-0.5 text-left font-sans text-[14px] leading-[19px] text-heading">
                {content}
              </Text>
            ) : (
              <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="mt-0.5 text-left font-sans-semibold text-[17px] leading-[22px] text-heading">
                {[label, day && t("report.simulationDay", { day })].filter(Boolean).join(" · ") || t(`report.about.${about}`)}
              </Text>
            )}
          </View>
        </View>
      )}

      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} className="mt-7 px-2 text-left font-sans-semibold text-[17px] text-heading">
        {about ? t("report.whatsWrong") : t("report.topic")}
      </Text>
      <View className="mt-3 flex-row flex-wrap gap-x-2 gap-y-[10px]">
        {about
          ? REPORT_ISSUES[about].map((key) => (
              <View key={key} className="max-w-full grow">
                <ConcernChip label={t(`report.issues.${key}`)} selected={issue === key} onPress={() => setIssue(key)} />
              </View>
            ))
          : REPORT_ISSUES.general.map((key) => (
              <View key={key} className="max-w-full grow">
                <ConcernChip label={t(`report.topics.${key}`)} selected={issue === key} onPress={() => setIssue(key)} />
              </View>
            ))}
      </View>

      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} className="mt-7 px-2 text-left font-sans-semibold text-[17px] text-heading">
        {about ? t("report.anythingToAdd") : t("report.whatHappened")}
      </Text>
      <GlassSurface radius={16} className="mt-3 h-[160px]">
        {focused && <View pointerEvents="none" className="absolute inset-0 rounded-[20px] border-[1.5px] border-brand dark:border-mark" />}
        <TextInput
          accessibilityLabel={t("report.whatHappened")}
          value={message}
          onChangeText={setMessage}
          placeholder={about ? t("report.contentPlaceholder") : t("report.placeholder")}
          placeholderTextColor={colors.foregroundMuted}
          multiline
          maxLength={REPORT_NOTE_MAX}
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
        {[about && isPublicReport(about) && t("report.notTold"), t("report.privacyNote")].filter(Boolean).join(" ")}
      </Text>
      <View className="mt-3 items-start px-2">
        <TextLink
          label={t("report.emailInstead")}
          onPress={() =>
            void reportProblem(
              user?.id,
              t("menu.reportSubject"),
              // The email carries what's reported too, like the in-app report.
              about
                ? `${t("menu.reportPrompt")}\n\n\nReported (${about}): ${params.subject}${day ? ` (day ${day})` : ""}`
                : t("menu.reportPrompt"),
            )
          }
        />
      </View>
    </Subpage>
  );
}
