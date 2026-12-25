import { CashIcon, PhoneIcon, ReturnIcon } from "@/components/icons";
import type { T } from "@/lib/market/t";

/** Why buying on Neem is safe: cash on delivery, the shop calls first, 7-day returns. */
export function TrustStrip({ t, className = "" }: { t: T; className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-2 text-[13.5px] font-medium text-heading ${className}`}>
      {([["cod", CashIcon], ["call", PhoneIcon], ["returns", ReturnIcon]] as const).map(([key, Icon]) => (
        <li key={key} className="flex items-center gap-2">
          <Icon size={17} className="shrink-0 text-mark" />
          {t(`home.trust.${key}`)}
        </li>
      ))}
    </ul>
  );
}
