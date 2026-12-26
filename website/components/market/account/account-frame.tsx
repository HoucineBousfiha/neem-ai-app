"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ChevronDownIcon } from "@/components/icons";
import { stripLocale } from "@/lib/i18n";
import { useResource } from "@/lib/market/resource";

import { useMarket } from "../context";
import { CARD, PRIMARY, Skeleton, TITLE } from "../parts";
import { Count } from "./account-menu";
import { Avatar } from "./avatar";
import { useMember } from "./member";
import { usePersonal } from "./personal";
import { usePlaces } from "./places";
import type { SignInReason } from "../sign-in-dialog";

type Props = {
  title: string;
  /** Beside the title: the page's one action. */
  action?: React.ReactNode;
  children: React.ReactNode;
};

/** The person's pages: their places at the side on a computer, the way back to Profile on a phone. */
export function AccountFrame({ title, action, children }: Props) {
  const { t, href } = useMarket();
  const home = stripLocale(usePathname()) === "/account";
  return (
    <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <SideMenu />
      <div className="min-w-0">
        {!home && (
          <Link href={href("/account")} className="-ms-1.5 mb-1 flex min-h-10 w-fit items-center gap-1 text-[14px] font-medium text-foreground-muted hover:text-heading lg:hidden">
            <ChevronDownIcon size={16} className="rotate-90 rtl:-rotate-90" />
            {t("profile.title")}
          </Link>
        )}
        <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className={TITLE}>{title}</h1>
          {action}
        </div>
        {children}
      </div>
    </div>
  );
}

function SideMenu() {
  const { t, href } = useMarket();
  const pathname = stripLocale(usePathname());
  const member = useMember();
  const places = usePlaces();
  const p = usePersonal();
  const me = useResource<{ isPro: boolean }>("me");
  return (
    <aside className={`${CARD} sticky top-[calc(var(--bar)+20px)] hidden p-2.5 lg:block`}>
      {member.status !== "guest" && <div className="flex min-h-16 items-center gap-3 px-2.5 pb-2.5">
        {member.status === "loading" ? (
          <>
            <Skeleton className="size-11 rounded-full" />
            <Skeleton className="h-4 w-28" />
          </>
        ) : (
          <>
            <Avatar name={member.firstName} photo={member.photo} size={44} />
            <span className="min-w-0 flex-1">
              <span dir="auto" className="block truncate text-[15.5px] font-semibold text-heading rtl:text-right">
                {member.name}
              </span>
              <span className="block truncate text-[13px] text-foreground-muted">{me.data ? p(me.data.isPro ? "menu.planPlus" : "menu.planFree") : "\u00a0"}</span>
            </span>
          </>
        )}
      </div>}
      <nav aria-label={t("profile.title")}>
        <ul className="space-y-0.5">
          {places.map(({ path, label, Icon, count }) => {
            const on = path === "/account" ? pathname === path : pathname.startsWith(path);
            return (
              <li key={path}>
                <Link href={href(path)} aria-current={on ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-lg px-2.5 text-[14.5px] ${on ? "bg-highlight font-semibold text-heading" : "text-foreground hover:bg-surface-muted hover:text-heading"}`}>
                  <Icon size={19} className={`shrink-0 ${on ? "text-mark" : "text-foreground-muted"}`} />
                  <span dir="auto" className="min-w-0 flex-1 truncate rtl:text-right">
                    {label}
                  </span>
                  {count > 0 && <Count count={count} />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}

/** What stands on a page that needs an account, for a guest: why, and the pop-up. */
export function SignInCard({ title, body, reason = { kind: "account" } }: { title: string; body: string; reason?: SignInReason }) {
  const { t, requireAccount } = useMarket();
  return (
    <section className={`${CARD} px-6 py-10 text-center`}>
      <h2 className="text-[19px] font-semibold text-balance text-heading">{title}</h2>
      <p className="mx-auto mt-2 max-w-[440px] text-[15px] leading-relaxed text-pretty text-foreground-muted">{body}</p>
      <button type="button" onClick={() => requireAccount(reason)} className={`${PRIMARY} mt-6`}>
        {t("profile.signIn")}
      </button>
    </section>
  );
}
