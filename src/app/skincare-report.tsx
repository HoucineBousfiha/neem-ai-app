import { Image } from "@/components/app-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { ReportRunCard } from "@/components/report/report-run";
import { formatShortDay } from "@/components/schedule/format";
import { SegmentedControl } from "@/components/segmented-control";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { ApiError, useApi } from "@/lib/api";
import { DEFAULT_PERIOD, PERIOD_DAYS, type PeriodDays, type ReportContent, type ReportKind, selectReport, selectSimulationReport } from "@/lib/report/select";
import type { ReportData } from "@/lib/report/types";
import { fetchReportData, useReportPdf } from "@/lib/report/use-report-pdf";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; data: ReportData; loadedAt: Date };

/**
 * Skincare Report, a bottom sheet from the menu or History: pick the complete report or a periodic
 * one (7, 30 or 90 days), then "Generate PDF Report". The records come from the server once; the PDF
 * is laid out and printed on the phone, then offered to the share sheet (save to Files, mail, print…).
 * A transparent modal route drawing the app's own sheet (backdrop, slide, solid cream surface), so it
 * looks the same on iOS and Android and both entry points share it. Neem Plus: the entry points open
 * the plans for Neem Free, and a Free account that gets here anyway is sent there by the server's 402.
 * With `simulationId` (a History card's "Download PDF") it is one simulation's report instead: no
 * choices, and the PDF is made as soon as the records are in, its steps shown in the sheet.
 */
export default function SkincareReport() {
  const { t } = useTranslation();
  const api = useApi();
  const colors = useThemeColors();
  const { simulationId } = useLocalSearchParams<{ simulationId?: string }>();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [kind, setKind] = useState<ReportKind>("complete");
  const [days, setDays] = useState<PeriodDays>(DEFAULT_PERIOD);
  const { run, generate, share, preview, discard } = useReportPdf();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // False while the sheet slides away; the route closes once it's gone.
  const [open, setOpen] = useState(true);

  // Closing waits for a report being made (its files are deleted with the sheet).
  const close = useCallback(() => {
    if (run.status === "generating" || !open) return;
    setOpen(false);
    setTimeout(() => (router.canGoBack() ? router.back() : router.replace("/home")), reduceMotion ? 0 : 230);
  }, [open, reduceMotion, run.status]);

  // Android back closes the sheet.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const fetchData = useCallback(async () => {
    try {
      setLoad({ status: "ready", data: await fetchReportData(api), loadedAt: new Date() });
    } catch (err) {
      // Not (or no longer) on Neem Plus: the plans instead of the sheet.
      if (err instanceof ApiError && err.status === 402) return router.replace("/paywall");
      console.warn("Loading the report data failed:", err);
      // A failed refresh keeps the records already shown.
      setLoad((current) => (current.status === "ready" ? current : { status: "error" }));
    }
  }, [api]);

  // Read again each time the screen shows, so a scan made in between is in the report.
  useFocusEffect(
    useCallback(() => {
      void fetchData();
    }, [fetchData]),
  );

  const content = useMemo<ReportContent | null>(() => {
    if (load.status !== "ready") return null;
    return simulationId ? selectSimulationReport(load.data, simulationId, load.loadedAt) : selectReport(load.data, kind, days, load.loadedAt);
  }, [load, kind, days, simulationId]);

  // One simulation's report: made at once (the tap on its card was the choice), once per sheet.
  const started = useRef(false);
  useEffect(() => {
    if (!simulationId || !content || started.current) return;
    started.current = true;
    void generate(async () => content);
  }, [simulationId, content, generate]);
  const simulation = simulationId ? (content?.simulations[0] ?? null) : null;

  // Another choice makes the finished PDF stale.
  const choose = (next: () => void) => {
    if (run.status === "generating") return;
    next();
    if (run.status === "ready") discard();
  };

  const generating = run.status === "generating";
  return (
    <View style={{ flex: 1 }} accessibilityViewIsModal>
      {open && (
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(200)}
          exiting={reduceMotion ? undefined : FadeOut.duration(200)}
          style={{ position: "absolute", inset: 0, backgroundColor: colors.scrim }}
        >
          <Pressable accessibilityRole="button" accessibilityLabel={t("skincareReport.close")} style={{ flex: 1 }} onPress={close} />
        </Animated.View>
      )}

      {open && (
        <Animated.View
          entering={reduceMotion ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
          exiting={reduceMotion ? undefined : SlideOutDown.duration(220)}
          style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8 }}
        >
          {/* A solid sheet, like the app's other sheets: the choices need a calm surface to read on. */}
          <View
            className="overflow-hidden rounded-[30px] border border-glass-edge/80 dark:border-glass-edge/15"
            style={{
              maxHeight: height - insets.top - insets.bottom - 24,
              backgroundColor: colors.glassSolid,
              boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
            }}
          >
            <View className="mb-1 mt-3 h-1.5 w-10 self-center rounded-full bg-foreground-subtle/40" />

            <View className="flex-row items-start gap-3 px-5 pt-2">
              <View className={`h-11 w-11 items-center justify-center rounded-full ${GLASS_LITE}`}>
                <SymbolView name={{ ios: "doc.richtext", android: "picture_as_pdf" }} size={20} tintColor={colors.mark} />
              </View>
              <View className="flex-1">
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[24px] leading-[30px] text-heading">
                  {simulationId ? t("skincareReport.simulationTitle") : t("skincareReport.title")}
                </Text>
                <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] leading-[19px] text-foreground-muted">
                  {simulationId ? t("skincareReport.simulationSubtitle") : t("skincareReport.subtitle")}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("skincareReport.close")}
                accessibilityState={{ disabled: generating }}
                disabled={generating}
                onPress={close}
                hitSlop={8}
              >
                {({ pressed }) => (
                  <View className={`h-8 w-8 items-center justify-center rounded-full ${GLASS_LITE}`} style={{ opacity: generating ? 0.4 : pressed ? 0.7 : 1 }}>
                    <SymbolView name={{ ios: "xmark", android: "close" }} size={12} weight="bold" tintColor={colors.foregroundMuted} />
                  </View>
                )}
              </Pressable>
            </View>

            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerClassName="px-5 pb-2" showsVerticalScrollIndicator={false}>
              {load.status === "loading" && <OptionsSkeleton single={!!simulationId} />}
              {load.status === "error" && (
                <View className="mt-4">
                  <ErrorState
                    bare
                    onRetry={() => {
                      setLoad({ status: "loading" });
                      void fetchData();
                    }}
                  />
                </View>
              )}
              {load.status === "ready" && simulationId && (
                <View>
                  {simulation ? (
                    <SimulationRow
                      name={simulation.product.name ?? simulation.product.brand ?? t("history.latestName")}
                      brand={simulation.product.name ? simulation.product.brand : null}
                      image={simulation.product.image}
                      savedAt={simulation.savedAt}
                    />
                  ) : (
                    <Notice icon={{ ios: "tray", android: "inbox" }} title={t("skincareReport.nothingTitle")} body={t("skincareReport.simulationGone")} />
                  )}
                  {run.status !== "idle" && (
                    <View className="mt-4">
                      <ReportRunCard run={run} onShare={(r) => void share(r)} onPreview={preview} />
                    </View>
                  )}
                </View>
              )}
              {load.status === "ready" && !simulationId && content && (
                <View>
                  <Text
                    accessibilityRole="header"
                    maxFontSizeMultiplier={1.3}
                    className="mb-2.5 mt-5 px-1 text-left font-sans-semibold text-[13px] uppercase tracking-[0.6px] text-foreground-muted"
                  >
                    {t("skincareReport.typeLabel")}
                  </Text>
                  <View accessibilityRole="radiogroup" className="gap-2.5">
                    <TypeOption
                      icon={{ ios: "books.vertical", android: "library_books" }}
                      title={t("skincareReport.complete.title")}
                      body={t("skincareReport.complete.body")}
                      selected={kind === "complete"}
                      onPress={() => choose(() => setKind("complete"))}
                    />
                    <TypeOption
                      icon={{ ios: "calendar", android: "date_range" }}
                      title={t("skincareReport.period.title")}
                      body={t("skincareReport.period.body")}
                      selected={kind === "period"}
                      onPress={() => choose(() => setKind("period"))}
                    />
                  </View>

                  {kind === "period" && content.range && (
                    <PeriodPicker days={days} onChange={(next) => choose(() => setDays(next))} from={content.range.fromKey} to={content.range.toKey} />
                  )}

                  {!content.hasContent ? (
                    <Notice
                      icon={{ ios: "tray", android: "inbox" }}
                      title={t("skincareReport.nothingTitle")}
                      body={kind === "period" ? t("skincareReport.nothingPeriod") : t("skincareReport.nothingBody")}
                    />
                  ) : (
                    content.quietPeriod && <Notice icon={{ ios: "leaf", android: "eco" }} body={t("skincareReport.quietPeriod")} />
                  )}

                  {run.status !== "idle" && (
                    <View className="mt-5">
                      <ReportRunCard run={run} onShare={(r) => void share(r)} onPreview={preview} />
                    </View>
                  )}
                </View>
              )}
            </ScrollView>

            {load.status === "ready" && (
              <View className="px-5 pb-5 pt-3">
                <PrimaryButton
                  label={t("skincareReport.generate")}
                  icon={{ ios: "doc.richtext", android: "picture_as_pdf" }}
                  disabled={!content?.hasContent || generating}
                  onPress={() => void generate(async () => (content?.hasContent ? content : null))}
                />
                <Text maxFontSizeMultiplier={1.3} className="mt-2.5 px-4 text-center font-sans text-[12px] leading-[17px] text-foreground-muted">
                  {t("skincareReport.privacyNote")}
                </Text>
              </View>
            )}
          </View>
        </Animated.View>
      )}
    </View>
  );
}

/** The simulation a report is about: the product photo the user took, its name and brand, when it was saved. */
function SimulationRow({ name, brand, image, savedAt }: { name: string; brand: string | null; image: string | null; savedAt: string }) {
  const { t, i18n } = useTranslation();
  const savedOn = new Date(savedAt).toLocaleDateString(i18n.language, { day: "numeric", month: "short", year: "numeric" });
  return (
    <View className={`mt-5 flex-row items-center gap-3.5 rounded-[22px] px-4 py-3.5 ${GLASS_LITE}`}>
      <View className={`h-12 w-12 overflow-hidden rounded-[14px] ${GLASS_LITE}`}>
        {image && <Image source={{ uri: image, cacheKey: image.split("?")[0] }} style={{ width: 48, height: 48 }} contentFit="cover" cachePolicy="memory-disk" transition={200} />}
      </View>
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-left font-display text-[17px] leading-[22px] text-heading">
          {name}
        </Text>
        <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
          {[brand, t("history.savedOn", { date: savedOn })].filter(Boolean).join(" · ")}
        </Text>
      </View>
    </View>
  );
}

function TypeOption({
  icon,
  title,
  body,
  selected,
  onPress,
}: {
  icon: SymbolViewProps["name"];
  title: string;
  body: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected, checked: selected }} accessibilityLabel={`${title}. ${body}`} onPress={onPress}>
      {({ pressed }) => (
        <View
          className={`flex-row items-center gap-3.5 rounded-[22px] px-4 py-3.5 ${GLASS_LITE}`}
          style={{
            opacity: pressed ? 0.88 : 1,
            // The chosen report gets a forest rim, so the selection reads at a glance.
            boxShadow: selected ? [{ offsetX: 0, offsetY: 0, blurRadius: 0, spreadDistance: 1.5, color: colors.brand, inset: true }] : undefined,
          }}
        >
          <View className={`h-11 w-11 items-center justify-center rounded-full ${GLASS_LITE}`}>
            <SymbolView name={icon} size={20} tintColor={colors.mark} />
          </View>
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-display text-[18px] leading-[23px] text-heading">
              {title}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] leading-[19px] text-foreground-muted">
              {body}
            </Text>
          </View>
          {/* Radio: a filled forest disc with a check when chosen, an empty ring otherwise. */}
          <View
            className="h-6 w-6 items-center justify-center rounded-full"
            style={
              selected
                ? { experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }
                : { borderWidth: 1.5, borderColor: colors.foregroundSubtle }
            }
          >
            {selected && <SymbolView name={{ ios: "checkmark", android: "check" }} size={12} weight="bold" tintColor={colors.onBrand} />}
          </View>
        </View>
      )}
    </Pressable>
  );
}

function PeriodPicker({ days, onChange, from, to }: { days: PeriodDays; onChange: (days: PeriodDays) => void; from: string; to: string }) {
  const { t } = useTranslation();
  const motion = useMotion();
  const options = PERIOD_DAYS.map((d) => ({ value: String(d) as `${PeriodDays}`, label: t(`skincareReport.periods.d${d}`) }));
  return (
    <Animated.View entering={motion.rise(0, 10)} className="mt-5">
      <Text maxFontSizeMultiplier={1.3} className="mb-2.5 px-2 text-left font-sans-semibold text-[13px] uppercase tracking-[0.6px] text-foreground-muted">
        {t("skincareReport.periodLabel")}
      </Text>
      <SegmentedControl size="compact" options={options} value={String(days) as `${PeriodDays}`} onChange={(v) => onChange(Number(v) as PeriodDays)} />
      <Text maxFontSizeMultiplier={1.3} className="mt-2 px-2 text-left font-sans text-[13px] text-foreground-muted">
        {t("skincareReport.range", { from: formatShortDay(from), to: formatShortDay(to) })}
      </Text>
    </Animated.View>
  );
}

function Notice({ icon, title, body }: { icon: SymbolViewProps["name"]; title?: string; body: string }) {
  const colors = useThemeColors();
  return (
    <View className={`mt-5 flex-row gap-3 rounded-[20px] px-4 py-3.5 ${GLASS_LITE}`}>
      <SymbolView name={icon} size={18} tintColor={colors.mark} />
      <View className="flex-1">
        {title && (
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[14px] leading-[19px] text-heading">
            {title}
          </Text>
        )}
        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[19px] text-foreground-muted">
          {body}
        </Text>
      </View>
    </View>
  );
}

/** The two report choices on their way, in their own shape (`single`: the one simulation's row). */
function OptionsSkeleton({ single = false }: { single?: boolean }) {
  const { t } = useTranslation();
  return (
    <SkeletonGroup label={t("simulationFlow.loading")} className="mt-5 gap-2.5">
      {!single && <Skeleton width={110} height={12} radius={6} />}
      {(single ? [0] : [0, 1]).map((i) => (
        <View key={i} className={`flex-row items-center gap-3.5 rounded-[22px] px-4 py-3.5 ${GLASS_LITE}`}>
          <Skeleton width={44} height={44} radius={22} />
          <View className="flex-1 gap-2">
            <Skeleton width="75%" height={15} radius={8} />
            <Skeleton width="90%" height={11} radius={6} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}
