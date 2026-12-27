import { CARD, CardSkeletons, GRID_BESIDE, PAGE, Skeleton } from "./parts";

// What each page shows from the tap until it is read: its own shape, so nothing jumps after.

export function HomeSkeleton() {
  return (
    <div className={PAGE} aria-busy="true">
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Skeleton className="-mx-4 -mt-4 h-[300px] rounded-none sm:mx-0 sm:mt-0 sm:h-[360px] sm:rounded-2xl lg:h-[400px]" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-1">
          <Skeleton className="min-h-[132px] rounded-2xl" />
          <Skeleton className="min-h-[132px] rounded-2xl" />
        </div>
      </div>
      <div className="mt-9 grid grid-cols-4 gap-3 lg:grid-cols-12">
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index} className="flex flex-col items-center gap-2">
            <Skeleton className="size-14 rounded-full" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-10 mb-4 h-6 w-44" />
      <CardSkeletons count={10} />
    </div>
  );
}

export function ExploreSkeleton() {
  return (
    <div className={PAGE} aria-busy="true">
      <div className="mb-4 flex h-11 items-center gap-6 border-b border-line sm:mb-5">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-16" />
      </div>
      <Skeleton className="h-9 w-64 max-w-full" />
      <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8">
        <Skeleton className="mt-4 hidden h-[560px] rounded-xl lg:block" />
        <div>
          <div className="flex items-center justify-between gap-4 py-4">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-10 w-40 rounded-full" />
          </div>
          <CardSkeletons count={8} className={GRID_BESIDE} />
        </div>
      </div>
    </div>
  );
}

export function ProductSkeleton() {
  return (
    <div className={PAGE} aria-busy="true">
      <Skeleton className="mb-4 h-4 w-40" />
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1.36fr)_minmax(380px,1fr)] lg:gap-8">
        <Skeleton className="-mx-4 aspect-square rounded-none sm:mx-0 sm:rounded-xl" />
        <div className={`${CARD} h-fit space-y-4 p-5`}>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-7 w-4/5" />
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-11 w-48" />
          <Skeleton className="h-12 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function ShopSkeleton() {
  return (
    <div className={PAGE} aria-busy="true">
      <Skeleton className="h-[230px] rounded-xl md:h-[160px]" />
      <Skeleton className="mt-7 mb-5 h-7 w-40" />
      <CardSkeletons count={10} />
    </div>
  );
}

/** One product on its way to the app: the picture, then the product, the code and the button. */
export function TrySkeleton() {
  return (
    <div className={PAGE} aria-busy="true">
      <div className="mx-auto grid max-w-[1040px] items-start gap-6 md:grid-cols-2 md:items-center md:gap-12">
        <Skeleton className="aspect-[4/3] rounded-2xl md:aspect-square" />
        <div>
          <Skeleton className="h-8 w-4/5" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="mt-5 h-20 rounded-xl" />
          <Skeleton className="mt-5 h-12 rounded-full" />
        </div>
      </div>
    </div>
  );
}
