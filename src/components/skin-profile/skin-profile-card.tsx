import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { TextLink } from "@/components/auth/form-bits";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Skeleton, SkeletonGroup, SkeletonText } from "@/components/skeleton/skeleton";
import { usePlus } from "@/lib/purchases";
import type { SkinProfileDto } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

const DOT = { mild: "bg-severity-mild", moderate: "bg-severity-moderate", high: "bg-severity-high" } as const;

/** Where the skin-profile editor returns once the new profile is saved. */
export type SkinProfileReturn = "/face-model" | "/scan-product";

/**
 * Opens the skin-profile editor (describe → review → save), then comes back to `returnTo`. A new
 * description is a Neem Plus feature (each one is a new AI reading and face): without Plus, the
 * paywall opens instead. The face model isn't touched.
 */
export function useEditSkinProfile(returnTo: SkinProfileReturn) {
  const plus = usePlus();
  return () => {
    if (!plus) return router.push("/paywall");
    router.push({ pathname: "/simulate/describe-skin", params: { purpose: "edit", returnTo } });
  };
}

/**
 * The user's current skin profile at a glance: the concerns read from it (with their severity),
 * their own description beneath, and "Edit". Shared by the face-model page and the step before
 * the scanner.
 */
export function SkinProfileCard({
  state,
  onEdit,
}: {
  state: { status: "loading" } | { status: "ready"; profile: SkinProfileDto | null } | { status: "error" };
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const profile = state.status === "ready" ? state.profile : null;

  return (
    <GlassSurface radius={16} className="px-5 py-4">
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 flex-row items-center gap-2">
          <SymbolView name={{ ios: "face.smiling", android: "face" }} size={17} tintColor={colors.mark} />
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[17px] text-heading">
            {t("skinProfileCard.title")}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityHint={t("skinProfileCard.editHint")} hitSlop={8} onPress={onEdit}>
          {({ pressed }) => (
            <View className={`h-9 items-center justify-center rounded-full px-4 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[14px] text-heading">
                {t(profile ? "skinProfileCard.edit" : "skinProfileCard.add")}
              </Text>
            </View>
          )}
        </Pressable>
      </View>

      {state.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-3 gap-3">
          <View className="flex-row gap-1.5">
            <Skeleton width={86} height={32} radius={16} />
            <Skeleton width={104} height={32} radius={16} />
            <Skeleton width={72} height={32} radius={16} />
          </View>
          <SkeletonText lines={2} lineHeight={11} />
        </SkeletonGroup>
      ) : state.status === "error" ? (
        <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
          {t("simulationFlow.errors.loadFailed")}
        </Text>
      ) : !profile ? (
        <View className="mt-2 items-start">
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
            {t("skinProfileCard.empty")}
          </Text>
          <View className="mt-1">
            <TextLink label={t("skinProfileCard.describe")} onPress={onEdit} />
          </View>
        </View>
      ) : (
        <>
          {/* What the AI read, first: each concern with its severity's color. */}
          <View className="mt-3 flex-row flex-wrap gap-1.5">
            {profile.concerns.map((c) => (
              <View
                key={c.concern}
                accessible
                accessibilityLabel={`${t(`skinConcerns.${c.concern}`)}, ${t(`skinProfile.severity.${c.severity}`)}`}
                className={`h-8 flex-row items-center gap-1.5 rounded-full px-3 ${GLASS_LITE}`}
              >
                <View className={`h-2 w-2 rounded-full ${DOT[c.severity]}`} />
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-heading">
                  {t(`skinConcerns.${c.concern}`)}
                </Text>
              </View>
            ))}
          </View>
          {/* Then the user's own words, quietly: the source, not the headline. */}
          {profile.description ? (
            <Text maxFontSizeMultiplier={1.3} numberOfLines={2} className="mt-3 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
              {profile.description}
            </Text>
          ) : null}
        </>
      )}
    </GlassSurface>
  );
}
