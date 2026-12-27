"use client";

import { useAuth } from "@clerk/nextjs";

import { saveFollow, useFollows } from "@/lib/market/follows-store";

import { useMarket } from "./context";
import { PRIMARY, SECONDARY } from "./parts";

/** Follow a shop, or stop. As wide in both states, and blank until it is known, so nothing moves. */
export function FollowButton({ shop }: { shop: { slug: string; name: string; logoPath: string | null } }) {
  const { t, href, everyCityWord, notify, requireAccount } = useMarket();
  const { isLoaded, isSignedIn } = useAuth();
  const { list, has } = useFollows(everyCityWord);
  const known = has(shop.slug);
  const on = isSignedIn === true && known === true;
  const waiting = !isLoaded || (isSignedIn && known === null && list.status === "loading");
  const id = `follow:${shop.slug}`;
  const change = async (follow: boolean) => {
    if (follow)
      notify({ id, tone: "good", title: t("alerts.shopFollowed", { shop: shop.name }), body: t("alerts.shopFollowedBody"), action: { label: t("alerts.view"), href: href("/account/favorites?tab=shops") } });
    else notify({ id, tone: "info", title: t("alerts.shopUnfollowed", { shop: shop.name }), action: { label: t("alerts.undo"), run: () => void change(true) } });
    if (!(await saveFollow(shop.slug, follow))) notify({ id, tone: "bad", title: t("alerts.followFailed"), body: t("alerts.offlineBody") });
  };
  return (
    <button
      type="button"
      disabled={waiting}
      aria-pressed={on}
      aria-label={t(on ? "follows.unfollowShop" : "follows.followShop", { shop: shop.name })}
      onClick={() => requireAccount({ kind: "follow", shop }, () => void change(!on))}
      className={`${on || waiting ? SECONDARY : `${PRIMARY} min-h-11`} w-full min-w-[124px] shrink-0 sm:w-auto text-[14.5px]`}>
      <span className={waiting ? "opacity-0" : undefined}>{t(on ? "follows.following" : "follows.follow")}</span>
    </button>
  );
}
