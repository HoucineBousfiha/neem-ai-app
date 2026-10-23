import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";

/**
 * The "How Neem works" tour while its page loads, in the same layout (demo-html.ts): the header,
 * the six step segments, the illustration stage, the step's text and the Neem AI note.
 */
export function DemoSkeleton({ insets }: { insets: { top: number; bottom: number; end: number } }) {
  const { t } = useTranslation();

  return (
    <SkeletonGroup
      label={t("simulationFlow.loading")}
      className="flex-1 gap-3 px-4"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <View className="h-11 flex-row items-center justify-between gap-3" style={{ paddingEnd: insets.end }}>
        <View className="flex-row items-center gap-2">
          <Skeleton width={26} height={26} radius={13} />
          <Skeleton width={150} height={18} radius={9} />
        </View>
        <Skeleton width={44} height={44} radius={22} />
      </View>

      <View className="h-6 flex-row items-center gap-1.5">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height={4} radius={2} style={{ flex: 1 }} />
        ))}
      </View>

      <View className="flex-1 gap-[18px]">
        <Skeleton height="100%" radius={32} style={{ flex: 1, height: undefined }} />
        <View className="gap-2.5 px-2">
          <Skeleton width="42%" height={12} radius={6} />
          <Skeleton width="78%" height={30} radius={12} />
          <Skeleton width="88%" height={16} radius={8} />
        </View>
        <Skeleton height={44} radius={18} />
      </View>
    </SkeletonGroup>
  );
}
