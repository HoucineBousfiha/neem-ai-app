import { UserIcon } from "@/components/icons";
import { ShopLogo } from "@/components/market/parts";

/** Who a chat is with. The green dot: they have Neem open right now. */
export function ChatAvatar({ name, logoPath, size, online = false }: { name: string | null; logoPath: string | null; size: number; online?: boolean }) {
  const dot = Math.max(12, Math.round(size * 0.28));
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      {name ? (
        <ShopLogo name={name} path={logoPath} size={size} />
      ) : (
        <span className="flex size-full items-center justify-center rounded-full bg-highlight text-mark">
          <UserIcon size={size * 0.5} />
        </span>
      )}
      {online && <span aria-hidden="true" className="absolute end-0 bottom-0 rounded-full border-2 border-surface bg-[var(--neem-alert-success)]" style={{ width: dot, height: dot }} />}
    </span>
  );
}

/** Three dots that breathe while someone writes. */
export const TypingDots = () => (
  <span aria-hidden="true" className="flex items-center gap-1">
    {[0, 1, 2].map((dot) => (
      <span key={dot} className="size-[7px] animate-pulse rounded-full bg-mark motion-reduce:animate-none" style={{ animationDelay: `${dot * 180}ms` }} />
    ))}
  </span>
);
