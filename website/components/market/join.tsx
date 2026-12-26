"use client";

import { useAuth } from "@clerk/nextjs";
import { isInviteToken } from "@neem/marketplace";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ensureAccount } from "@/lib/account";
import { ApiError, asGuest, marketFetch, twice } from "@/lib/market/api";
import { signInPath } from "@/lib/market/return-path";

import { useMarket } from "./context";
import { CARD, Message, PRIMARY, SECONDARY, ShopLogo, Skeleton } from "./parts";

type Invite = { state: "open" | "used" | "expired"; shop: { name: string; slug: string } };
type Closed = "used" | "expired" | "not_found";

/** The link a shop's owner shares: who invites, what staff do, then join in the app or here. */
export function JoinPage({ token }: { token: string }) {
  const { t, web, href, notify } = useMarket();
  const { isSignedIn, getToken } = useAuth();
  const valid = isInviteToken(token);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [closed, setClosed] = useState<Closed | null>(valid ? null : "not_found");
  const [failed, setFailed] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState<string | null>(null);

  const load = useCallback(
    () =>
      twice(() => marketFetch<Invite>(`shop-invites/${token}`, asGuest))
        .then((answer) => {
          setInvite(answer);
          if (answer.state !== "open") setClosed(answer.state);
        })
        .catch((err: unknown) => (err instanceof ApiError && err.status === 404 ? setClosed("not_found") : setFailed(true))),
    [token],
  );
  useEffect(() => {
    if (valid) void load();
  }, [valid, load]);

  const join = async () => {
    setJoining(true);
    try {
      await ensureAccount(getToken);
      const { shopName } = await marketFetch<{ shopName: string }>(`shop-invites/${token}/accept`, getToken, { method: "POST" });
      setJoined(shopName);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      if (code === "invite_used" || code === "invite_expired" || (err instanceof ApiError && err.status === 404)) setClosed(code === "invite_used" ? "used" : code === "invite_expired" ? "expired" : "not_found");
      else
        notify({
          id: "join",
          tone: "bad",
          title: web("joinFailed"),
          body: code === "has_shop" ? web("joinHasShop") : code === "team_full" ? web("joinTeamFull") : err instanceof ApiError ? web("failed") : web("offline"),
        });
    }
    setJoining(false);
  };

  if (joined)
    return (
      <Message title={web("joined", { shop: joined })} body={web("joinedBody")}>
        <Link href={href("/seller")} className={PRIMARY}>
          {web("openSeller")}
        </Link>
      </Message>
    );
  if (closed)
    return (
      <Message title={t(`join.closed.${closed}`)} body={t("join.closedBody")}>
        <Link href={href("/market")} className={PRIMARY}>
          {t("join.home")}
        </Link>
      </Message>
    );
  if (failed)
    return (
      <Message title={web("failed")}>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            void load();
          }}
          className={PRIMARY}>
          {web("retry")}
        </button>
      </Message>
    );
  if (!invite) return <Skeleton className="mx-auto h-80 max-w-[560px] rounded-xl" />;
  return (
    <section className={`${CARD} mx-auto max-w-[560px] p-6`}>
      <ShopLogo name={invite.shop.name} path={null} size={56} />
      <h1 className="mt-4 text-[22px] leading-snug font-semibold text-heading">{t("join.invited", { shop: invite.shop.name })}</h1>
      <ul className="mt-4 list-disc space-y-2 ps-5 text-[15px] leading-relaxed text-foreground">
        <li>{t("join.pointProducts")}</li>
        <li>{t("join.pointOrders")}</li>
        <li>{t("join.pointOwner")}</li>
      </ul>
      <p className="mt-4 text-[14px] leading-relaxed text-foreground-muted">{web("joinBody")}</p>
      <div className="mt-6 flex flex-col gap-3">
        {isSignedIn ? (
          <button type="button" disabled={joining} onClick={() => void join()} className={PRIMARY}>
            {joining ? t("join.joining", { shop: invite.shop.name }) : t("join.join")}
          </button>
        ) : (
          <Link href={href(signInPath(href(`/join/${token}`)))} className={PRIMARY}>
            {web("joinSignIn")}
          </Link>
        )}
        <a href={`neemaiapp://join/${token}`} className={`${SECONDARY} hidden pointer-coarse:inline-flex`}>
          {web("openApp")}
        </a>
      </div>
    </section>
  );
}
