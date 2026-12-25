"use client";

import { useMarket } from "./context";
import { CardSkeletons, GRID, SECONDARY } from "./parts";

/** How much of the list is shown, and the rest on request: the footer stays within reach. */
export function LoadMore({ shown, total, loading, onMore, grid = GRID }: { shown: number; total: number; loading: boolean; onMore: () => void; grid?: string }) {
  const { web } = useMarket();
  if (loading)
    return (
      <div className="mt-2.5 sm:mt-4">
        <CardSkeletons count={5} className={grid} />
      </div>
    );
  if (shown >= total) return null;
  return (
    <div className="mt-7 flex flex-col items-center gap-3">
      <p className="text-[13.5px] text-foreground-muted">{web("shownOf", { shown, total })}</p>
      <button type="button" onClick={onMore} className={`${SECONDARY} min-w-[220px]`}>
        {web("loadMore")}
      </button>
    </div>
  );
}
