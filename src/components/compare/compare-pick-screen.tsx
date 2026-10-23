import { Image } from "@/components/app-image";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, View } from "react-native";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { useIsFree } from "@/lib/purchases";
import { isActive, listSimulations, type SimulationDto, useImageWidths, useSimulation } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

import { productTitle } from "./pair-compare";

const PHOTO = 56;

/**
 * Compare side by side, first step (Neem Plus): the user's other saved simulations, on any face (those
 * on another face are marked, since the face then differs too). Picking one opens the comparison in
 * this screen's place; with none, the way to make one.
 */
export function ComparePickScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const widths = useImageWidths();
  const { simulationId } = useLocalSearchParams<{ simulationId: string }>();
  const current = useSimulation(simulationId);
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | { status: "ready"; simulations: SimulationDto[] }>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  // Neem Plus only: reached without it (a link, Plus just ended), the plans open instead.
  const free = useIsFree();
  useEffect(() => {
    if (free) router.replace("/paywall");
  }, [free]);

  useEffect(() => {
    let cancelled = false;
    listSimulations(api, "saved", widths)
      .then((simulations) => !cancelled && setState({ status: "ready", simulations }))
      .catch((err) => {
        console.warn("Loading simulations to compare failed:", err);
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [api, widths.full, widths.thumb, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const a = current.simulation;
  const choices = state.status === "ready" && a ? state.simulations.filter((s) => s.id !== a.id && !isActive(s.status)) : null;
  const pick = (b: SimulationDto) => router.replace({ pathname: "/simulate/compare", params: { a: simulationId, b: b.id } });

  return (
    <Subpage
      title={t("compare.pickTitle")}
      subtitle={a ? t("compare.pickSubtitle", { product: productTitle(a.product, t("history.latestName")) }) : undefined}
      backLabel={t("freeSimulation.back")}
    >
      <View className="mt-6 gap-3">
        {state.status === "error" || current.error ? (
          <ErrorState
            onRetry={() => {
              setAttempt((n) => n + 1);
              void current.reload();
            }}
          />
        ) : !choices ? (
          <SkeletonGroup label={t("simulationFlow.loading")} className="gap-3">
            {[0, 1, 2].map((i) => (
              <GlassSurface key={i} radius={24} className="flex-row items-center gap-3.5 p-3.5">
                <Skeleton width={PHOTO} height={PHOTO} radius={16} />
                <View className="flex-1 gap-2">
                  <Skeleton width="70%" height={15} radius={8} />
                  <Skeleton width="40%" height={11} radius={6} />
                </View>
              </GlassSurface>
            ))}
          </SkeletonGroup>
        ) : choices.length === 0 ? (
          <GlassSurface radius={26} className="items-center px-6 py-8">
            <SymbolView name={{ ios: "square.split.2x1", android: "compare" }} size={28} tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-display text-[22px] leading-[28px] text-heading">
              {t("compare.emptyTitle")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
              {t("compare.emptyBody")}
            </Text>
            <View className="mt-5 self-stretch">
              <PrimaryButton label={t("compare.scan")} icon={{ ios: "barcode.viewfinder", android: "qr_code_scanner" }} onPress={() => router.push("/scan-product")} />
            </View>
          </GlassSurface>
        ) : (
          choices.map((simulation) => (
            <Choice
              key={simulation.id}
              simulation={simulation}
              otherFace={simulation.faceModel.id !== a?.faceModel.id}
              onPress={() => pick(simulation)}
            />
          ))
        )}
      </View>
    </Subpage>
  );
}

/**
 * One simulation to compare with: the product photo the user took, its name and brand, when it was
 * saved, and a "Different face" note when it was simulated on another face than the first one.
 */
function Choice({ simulation, otherFace, onPress }: { simulation: SimulationDto; otherFace: boolean; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const { name, brand, imageUrl } = simulation.product;
  const title = productTitle(simulation.product, t("history.latestName"));
  const savedOn = simulation.savedAt
    ? new Date(simulation.savedAt).toLocaleDateString(i18n.language, { day: "numeric", month: "short", year: "numeric" })
    : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[t("compare.pickLabel", { product: title }), otherFace && t("compare.differentFace"), savedOn].filter(Boolean).join(", ")}
      onPress={onPress}
    >
      {({ pressed }) => (
        <GlassSurface radius={24} className="flex-row items-center gap-3.5 p-3.5" style={{ opacity: pressed ? 0.85 : 1 }}>
          <View className={`overflow-hidden rounded-[16px] ${GLASS_LITE}`} style={{ width: PHOTO, height: PHOTO }}>
            <Image
              // Signed URL that changes daily: cached under its stable file path.
              source={{ uri: imageUrl, cacheKey: imageUrl.split("?")[0] }}
              style={{ width: PHOTO, height: PHOTO }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={200}
            />
          </View>
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-left font-display text-[17px] leading-[22px] text-heading">
              {title}
            </Text>
            {brand && name && (
              <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                {brand}
              </Text>
            )}
            {savedOn && (
              <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="mt-0.5 text-left font-sans text-[12px] text-foreground-muted">
                {t("history.savedOn", { date: savedOn })}
              </Text>
            )}
            {otherFace && (
              <View className="mt-1 flex-row items-center gap-1">
                <SymbolView name={{ ios: "person.crop.circle", android: "face" }} size={12} tintColor={colors.foregroundMuted} />
                <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-left font-sans text-[12px] text-foreground-muted">
                  {t("compare.differentFace")}
                </Text>
              </View>
            )}
          </View>
          <ChevronEnd />
        </GlassSurface>
      )}
    </Pressable>
  );
}

function ChevronEnd() {
  const colors = useThemeColors();
  return (
    <SymbolView
      tintColor={colors.foregroundMuted}
      name={{ ios: "chevron.right", android: "chevron_right" }}
      size={14}
      weight="semibold"
      style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
    />
  );
}
