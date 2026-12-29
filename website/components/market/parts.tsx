import Image from "next/image";

import { CategoryIcon, StarIcon } from "@/components/icons";
import { imageKitUrl } from "@/lib/imagekit";

// Pieces the marketplace pages share (rule 5: flat cards, one green main button, text only). No
// hooks, so pages rendered on the server use them too.

export const PAGE = "mx-auto w-full max-w-[1400px] px-4 sm:px-6";
export const CARD = "rounded-xl border border-line bg-surface";
export const FIELD =
  "h-12 w-full rounded-xl border border-line bg-surface px-4 text-[15px] text-heading outline-none placeholder:text-foreground-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-mark aria-invalid:border-danger";
export const PRIMARY = "btn-primary inline-flex min-h-12 items-center justify-center rounded-full px-6 text-center pointer-fine:min-h-11 text-[15px] font-semibold disabled:opacity-45";
export const SECONDARY = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line bg-surface-muted px-5 text-center text-[14.5px] font-semibold text-heading hover:border-mark hover:bg-highlight active:brightness-95";
/** A page's name. */
export const TITLE = "text-[26px] leading-tight font-semibold tracking-[-0.01em] text-heading sm:text-[32px] max-[359px]:text-[22px] rtl:tracking-normal";
export const TEXT_LINK = "font-semibold text-mark underline-offset-2 hover:underline";
/** The gold of a rating's stars, as in the app. */
const HONEY = "text-[var(--neem-plus-honey)]";

/** A product's photo on its pale stage, or its category's icon while it has none. */
export function ProductImage({ path, icon, alt = "", sizes, preload = false, contain = false, first }: { path: string | null; icon: string | null; alt?: string; sizes: string; preload?: boolean; contain?: boolean; /** The same photo as a card showed it (its `sizes`): already here, it stands in until this one is. */ first?: string }) {
  return (
    <span className="relative flex size-full items-center justify-center overflow-hidden bg-[var(--neem-stage)] text-mark">
      {path && first && <Image src={path} alt="" fill sizes={first} loading="eager" className={contain ? "object-contain" : "object-cover"} />}
      {path ? <Image src={path} alt={alt} fill sizes={sizes} loading={preload ? "eager" : undefined} fetchPriority={preload ? "high" : undefined} className={contain ? "object-contain" : "object-cover"} /> : <CategoryIcon name={icon} className="size-[30%]" strokeWidth={1.1} />}
    </span>
  );
}

/** A small square photo in a list (cart, orders). */
export function Thumb({ path, icon, size = 64 }: { path: string | null; icon: string | null; size?: number }) {
  return (
    <span className="block shrink-0 overflow-hidden rounded-lg" style={{ width: size, height: size }}>
      <ProductImage path={path} icon={icon} sizes={`${size}px`} />
    </span>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toLocaleUpperCase() ?? "")
    .join("");

export function ShopLogo({ name, path, size = 44 }: { name: string; path: string | null; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand font-semibold text-on-brand" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {path ? (
        // ImageKit sizes it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageKitUrl(path, { width: size * 2 })} alt="" className="size-full object-cover" />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
    </span>
  );
}

/** Five stars, filled to `value` (0–5); half stars fill from the reading side. */
export function Stars({ value, size = 14, label }: { value: number; size?: number; label?: string }) {
  return (
    <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="relative inline-flex shrink-0 text-foreground-subtle/45">
      {[1, 2, 3, 4, 5].map((star) => (
        <StarIcon key={star} size={size} />
      ))}
      <span className={`absolute inset-y-0 start-0 flex overflow-hidden ${HONEY}`} style={{ width: `${(Math.round(value * 2) / 10) * 100}%` }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <StarIcon key={star} size={size} className="shrink-0" />
        ))}
      </span>
    </span>
  );
}

export const RatingStar = ({ size = 13 }: { size?: number }) => <StarIcon size={size} className={HONEY} />;

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none ${className}`} />;
}

export const GRID = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 min-[1400px]:grid-cols-6";
/** Explore's shops, beside its filters. */
export const SHOP_GRID = "grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4 min-[1400px]:grid-cols-3";
/** Beside a column of filters or a shop's card. */
export const GRID_BESIDE = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 min-[1400px]:grid-cols-5";

export function CardSkeletons({ count = 10, className = GRID }: { count?: number; className?: string }) {
  return (
    <div className={className}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={`${CARD} overflow-hidden`}>
          <Skeleton className="aspect-square rounded-none" />
          <div className="space-y-2.5 p-3 pb-5">
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="mt-4 h-5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Nothing here, or it didn't load: what it means and the way on. */
export function Message({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <div className={`${CARD} mx-auto flex w-full max-w-[560px] flex-col items-center px-6 py-10 text-center`}>
      <h1 className="text-[20px] font-semibold text-heading">{title}</h1>
      {body && <p className="mt-2 max-w-[420px] text-[15px] leading-relaxed text-foreground-muted">{body}</p>}
      {children && <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{children}</div>}
    </div>
  );
}
