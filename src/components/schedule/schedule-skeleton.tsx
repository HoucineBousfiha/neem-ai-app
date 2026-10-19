import { useTranslation } from "react-i18next";
import { useWindowDimensions, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { Skeleton, SkeletonGroup, SkeletonText } from "@/components/skeleton/skeleton";

const EDGE = 24;
const GAP = 14;

/** The week strip on its way: its title row and seven day capsules. */
export function WeekStripSkeleton() {
  return (
    <View>
      <View className="mb-3 flex-row items-center justify-between px-1">
        <Skeleton width={150} height={20} radius={10} />
        <Skeleton width={70} height={32} radius={16} />
      </View>
      <View className="flex-row" style={{ gap: 6 }}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} className="flex-1">
            <Skeleton height={74} radius={999} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** A day's tasks on their way: a slot title over a card of task rows. */
export function SlotsSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <View>
      <View className="mb-2.5 px-1">
        <Skeleton width={110} height={21} radius={10} />
      </View>
      <GlassSurface radius={24} className="py-1.5">
        {Array.from({ length: rows }, (_, i) => (
          <View key={i}>
            {i > 0 && <View className="mx-5 my-0.5 h-px bg-accent/25 dark:bg-glass-edge/50" />}
            <View className="mx-1.5 min-h-[70px] flex-row items-center gap-3.5 px-3.5 py-3">
              <Skeleton width={44} height={44} radius={22} />
              <View className="flex-1">
                <SkeletonText lines={2} lineHeight={12} lastWidth="45%" />
              </View>
              <Skeleton width={28} height={28} radius={14} />
            </View>
          </View>
        ))}
      </GlassSurface>
    </View>
  );
}

/** The product shelf on its way: its title and the first cards, running off the edge like the real one. */
export function ShelfSkeleton() {
  const { width } = useWindowDimensions();
  const cardWidth = Math.round(Math.min(280, Math.max(210, width * 0.6)));
  return (
    <View>
      <View className="mb-3 px-1">
        <Skeleton width={140} height={22} radius={11} />
      </View>
      <View className="flex-row overflow-hidden" style={{ marginHorizontal: -EDGE, paddingHorizontal: EDGE, gap: GAP }}>
        {[0, 1].map((i) => (
          <GlassSurface key={i} radius={26} style={{ width: cardWidth }}>
            <View className="m-2">
              <Skeleton height={cardWidth - 16} radius={20} />
            </View>
            <View className="gap-2 px-4 pb-4 pt-1.5">
              <Skeleton width="75%" height={17} radius={8} />
              <Skeleton width="45%" height={12} radius={6} />
              <View className="mt-2 flex-row gap-1.5">
                <Skeleton width={74} height={28} radius={14} />
                <Skeleton width={74} height={28} radius={14} />
              </View>
            </View>
          </GlassSurface>
        ))}
      </View>
    </View>
  );
}

/** My Schedule before the first load: the strip, a day's tasks and the shelf, in their places. */
export function ScheduleSkeleton() {
  const { t } = useTranslation();
  return (
    <SkeletonGroup label={t("simulationFlow.loading")} className="gap-6">
      <WeekStripSkeleton />
      <SlotsSkeleton />
      <ShelfSkeleton />
    </SkeletonGroup>
  );
}
