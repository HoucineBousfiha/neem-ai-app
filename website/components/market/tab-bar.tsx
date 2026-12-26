"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CartIcon, GridIcon, HomeIcon, SparklesIcon, UserIcon } from "@/components/icons";
import { stripLocale } from "@/lib/i18n";
import { useCartCount } from "@/lib/market/cart-store";

import { useMarket } from "./context";
import { CountBadge } from "./mini-cart";

/** Where the tab bar stands: the places. A product and the checkout keep their own button there. */
export const hasTabs = (pathname: string) => !pathname.startsWith("/products/") && !pathname.startsWith("/checkout") && !pathname.startsWith("/join/");

/** The marketplace's five places at the bottom of a phone, the same as the app's tab bar. */
export function TabBar() {
  const { t, web, href } = useMarket();
  const pathname = stripLocale(usePathname());
  const count = useCartCount();
  if (!hasTabs(pathname)) return null;
  const tabs = [
    { path: "/market", label: web("home"), Icon: HomeIcon, on: pathname === "/market" },
    { path: "/explore", label: web("categories"), Icon: GridIcon, on: pathname === "/explore" },
    { path: "/simulate", label: t("simulate.title"), Icon: SparklesIcon, on: pathname.startsWith("/simulate") },
    { path: "/cart", label: t("cart.title"), Icon: CartIcon, on: pathname === "/cart" },
    { path: "/account", label: t("profile.title"), Icon: UserIcon, on: pathname.startsWith("/account") || pathname.startsWith("/orders") },
  ];
  return (
    <nav aria-label={web("home")} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="mx-auto grid h-[59px] max-w-[560px] grid-cols-5">
        {tabs.map(({ path, label, Icon, on }) => (
          <li key={path}>
            <Link href={href(path)} aria-current={on ? "page" : undefined} className={`flex h-full flex-col items-center justify-center gap-1 px-1 text-[11.5px] ${on ? "font-semibold text-mark" : "font-medium text-foreground-muted hover:text-heading"}`}>
              <span className="relative">
                <Icon size={22} strokeWidth={on ? 2 : 1.6} />
                {path === "/cart" && <CountBadge count={count} />}
              </span>
              <span className="max-w-full truncate">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
