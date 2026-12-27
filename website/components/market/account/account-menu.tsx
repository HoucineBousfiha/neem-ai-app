"use client";

import { useClerk } from "@clerk/nextjs";
import { formatMad } from "@neem/marketplace";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { UserIcon } from "@/components/icons";
import { useBrowsingHistory } from "@/lib/market/history-store";
import { useResource } from "@/lib/market/resource";

import { useMarket } from "../context";
import { PANEL, useHoverPanel } from "../hover-panel";
import { PRIMARY, Skeleton, TEXT_LINK, Thumb } from "../parts";
import { Avatar } from "./avatar";
import { useMember } from "./member";
import { usePlaces } from "./places";

const RECENT = 4;

/** The account in the header: "Sign in" opens the pop-up; once in, the person's name leads to their profile. Resting on it shows its places. */
export function AccountMenu() {
  // Another page: the menu starts closed again.
  return <Menu key={usePathname()} />;
}

function Menu() {
  const { t, web, href, requireAccount } = useMarket();
  const member = useMember();
  const { open, setOpen, area } = useHoverPanel();
  const guest = member.status === "guest";
  const unread = useResource<{ unread: number }>("notifications").data?.unread ?? 0;
  const line = "flex h-11 items-center gap-2.5 rounded-full px-2.5 text-start hover:bg-surface-muted";
  const words = (top: string) => (
    <span className="hidden min-w-0 leading-tight lg:block">
      <span className="block max-w-[130px] truncate text-[14px] font-semibold text-heading">{top}</span>
      <span className="block max-w-[150px] truncate text-[12px] text-foreground-muted">{web("accountHint")}</span>
    </span>
  );
  return (
    <div {...area} className="relative">
      {member.status === "member" ? (
        <Link href={href("/account")} aria-label={unread > 0 ? `${t("profile.title")}, ${t("home.notificationsUnread", { count: unread })}` : t("profile.title")} className={line}>
          <span className="relative">
            <Avatar name={member.firstName} photo={member.photo} size={30} />
            {unread > 0 && <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full border-2 border-canvas bg-danger" />}
          </span>
          {words(member.firstName ? web("hello", { name: `\u2068${member.firstName}\u2069` }) : web("yourAccount"))}
        </Link>
      ) : (
        <button
          type="button"
          aria-label={web("signIn")}
          onClick={() => {
            setOpen(false);
            requireAccount({ kind: "account" });
          }}
          className={line}>
          <UserIcon size={22} className="shrink-0 text-heading" />
          {words(web("signIn"))}
        </button>
      )}
      {open && member.status !== "loading" && <Panel guest={guest} onSignIn={() => setOpen(false)} />}
    </div>
  );
}

function Panel({ guest, onSignIn }: { guest: boolean; onSignIn: () => void }) {
  const { t, web, href, everyCityWord, locale, requireAccount } = useMarket();
  const places = usePlaces();
  const { signOut } = useClerk();
  const recent = useBrowsingHistory(everyCityWord);
  const cards = recent.products.slice(0, RECENT);
  // What a guest has without an account.
  const shown = guest ? places.filter((place) => ["/orders", "/account/history", "/seller"].includes(place.path)) : places;
  return (
    <div className={`${PANEL} end-0 hidden overflow-hidden md:flex`}>
      {(cards.length > 0 || recent.status === "loading") && (
        <section className="w-[270px] border-e border-line p-4 max-lg:hidden">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[14.5px] font-semibold text-heading">{t("home.recent")}</h2>
            <Link href={href("/account/history")} className={`py-1 text-[13px] ${TEXT_LINK}`}>
              {t("home.seeAll")}
            </Link>
          </div>
          <ul className="mt-1">
            {cards.length === 0
              ? Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="my-2.5 h-12" />)
              : cards.map(({ card }) => (
                  <li key={card.slug}>
                    <Link href={href(`/products/${card.slug}`)} className="group/line flex items-center gap-3 py-2">
                      <Thumb path={card.imagePath} icon={card.icon} size={48} />
                      <span className="min-w-0 flex-1">
                        <span dir="auto" className="block truncate text-[13.5px] font-medium text-heading underline-offset-2 group-hover/line:underline rtl:text-right">
                          {card.name}
                        </span>
                        <span className="block text-[13px] text-foreground-muted">{formatMad(card.price, locale)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
          </ul>
        </section>
      )}
      <div className="w-[296px] p-2.5">
        {guest && (
          <div className="px-2 pt-2 pb-3">
            <p className="text-[14.5px] leading-snug font-semibold text-pretty text-heading">{web("guestTitle")}</p>
            <button
              type="button"
              onClick={() => {
                onSignIn();
                requireAccount({ kind: "account" });
              }}
              className={`${PRIMARY} mt-3 w-full px-3 text-[14.5px]`}>
              {t("profile.signIn")}
            </button>
          </div>
        )}
        <ul>
          {shown.map(({ path, label, Icon, count }) => (
            <li key={path}>
              <Link href={href(path)} className="flex min-h-10 items-center gap-3 rounded-lg px-2.5 text-[14px] text-foreground hover:bg-surface-muted hover:text-heading">
                <Icon size={18} className="shrink-0 text-mark" />
                <span dir="auto" className="min-w-0 flex-1 truncate rtl:text-right">
                  {label}
                </span>
                {count > 0 && <Count count={count} />}
              </Link>
            </li>
          ))}
        </ul>
        {!guest && (
          <button type="button" onClick={() => void signOut({ redirectUrl: href("/market") })} className="mt-1 flex min-h-10 w-full items-center border-t border-line px-2.5 pt-1 text-[14px] text-foreground-muted hover:text-heading">
            {web("signOut")}
          </button>
        )}
      </div>
    </div>
  );
}

export const Count = ({ count }: { count: number }) => <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11.5px] font-semibold text-on-brand">{count > 99 ? "99+" : count}</span>;

/** On a phone, beside the city at the top of every page, until someone is signed in. */
export function SignInPill() {
  const { web, requireAccount } = useMarket();
  const member = useMember();
  if (member.status !== "guest") return null;
  return (
    <button type="button" onClick={() => requireAccount({ kind: "account" })} className="ms-1 h-9 shrink-0 rounded-full border border-line bg-surface px-3.5 text-[13.5px] font-semibold text-heading hover:border-mark hover:bg-highlight">
      {web("signIn")}
    </button>
  );
}
