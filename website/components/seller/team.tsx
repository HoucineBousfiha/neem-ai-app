"use client";

import { useCallback, useEffect, useState } from "react";

import { DialogFrame } from "@/components/market/dialog";
import { FIELD, PRIMARY, SECONDARY, Skeleton } from "@/components/market/parts";
import { useLive } from "@/lib/live";
import { ApiError, type CreateInviteResponse, type Team as TeamData } from "@/lib/seller/api";
import { INVITE_DAYS, inviteLink } from "@/neem/shared/marketplace/team";

import { Question } from "./fields";
import { formatDay, LoadFailed } from "./parts";
import { sendTwice, useSeller, useShopData } from "./seller-context";

type State = { status: "loading" } | { status: "ready"; team: TeamData } | { status: "error" };
type Invite = { status: "making" } | { status: "ready"; link: string };
const ACTION = "shrink-0 rounded-full px-3 py-2 text-[14px] font-semibold";

/** Who works in the shop, and the links that let someone in (the owner's only). */
export function Team() {
  const { t, w, locale, say, href } = useSeller();
  const { api, shop } = useShopData();
  const [state, setState] = useState<State>({ status: "loading" });
  const [invite, setInvite] = useState<Invite | null>(null);
  const [ask, setAsk] = useState<{ kind: "member"; id: string; name: string } | { kind: "link"; id: string } | null>(null);

  const load = useCallback(
    () =>
      api<TeamData>("my-shop/team")
        .then((team) => setState({ status: "ready", team }))
        .catch(() => setState((now) => (now.status === "ready" ? now : { status: "error" }))),
    [api],
  );
  useEffect(() => {
    load();
  }, [load]);
  useLive((change) => {
    if (change === null || (change.scope === "shop" && change.what === "team")) void load();
  });

  if (state.status === "error")
    return (
      <LoadFailed
        text={t("market.team.loadFailed")}
        onRetry={() => {
          setState({ status: "loading" });
          load();
        }}
      />
    );
  if (state.status === "loading") return <Skeleton className="h-40 rounded-xl" />;
  const { team } = state;
  const full = team.members.length + team.invites.length >= team.maxTeam;

  const create = () => {
    setInvite({ status: "making" });
    api<CreateInviteResponse>("my-shop/team", { method: "POST" })
      .then(({ token, invite: made }) => {
        setInvite({ status: "ready", link: inviteLink(`${window.location.origin}${href("/")}`, token) });
        setState((now) => (now.status === "ready" ? { status: "ready", team: { ...now.team, invites: [...now.team.invites, made] } } : now));
      })
      .catch((err: unknown) => {
        setInvite(null);
        if (err instanceof ApiError && err.code === "team_full") say({ id: "invite", tone: "bad", title: t("alerts.teamFull"), body: t("alerts.teamFullBody") });
        else say({ id: "invite", tone: "bad", title: t("alerts.inviteFailed"), body: t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody"), action: { label: t("alerts.retry"), run: create } });
      });
  };

  /** Shows the change at once; puts the team back when it fails. */
  const change = (next: TeamData, path: string, good: string, bad: string) => {
    setAsk(null);
    setState({ status: "ready", team: next });
    say({ id: path, tone: "good", title: good });
    sendTwice(() => api(path, { method: "DELETE" })).catch((err: unknown) => {
      setState({ status: "ready", team });
      say({ id: path, tone: "bad", title: bad, body: t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody") });
    });
  };
  const confirm = () => {
    if (ask?.kind === "member") change({ ...team, members: team.members.filter((member) => member.userId !== ask.id) }, `my-shop/team/members/${encodeURIComponent(ask.id)}`, t("alerts.memberRemoved", { name: ask.name }), t("alerts.memberRemoveFailed"));
    else if (ask) change({ ...team, invites: team.invites.filter((item) => item.id !== ask.id) }, `my-shop/team/invites/${encodeURIComponent(ask.id)}`, t("alerts.inviteRevoked"), t("alerts.inviteRevokeFailed"));
  };

  return (
    <div>
      <p className="text-[14.5px] leading-relaxed text-foreground-muted">{t("market.team.intro")}</p>
      <ul className="mt-3 divide-y divide-line">
        {team.members.map((member) => {
          const name = member.name ?? t("market.team.member");
          return (
            <li key={member.userId} className="flex min-h-[60px] items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-medium text-heading">
                  <bdi>{name}</bdi> {member.you && <span className="font-normal text-foreground-muted">{t("market.team.you")}</span>}
                </span>
                <span className="block text-[13.5px] text-foreground-muted">{member.role === "owner" ? t("market.team.owner") : t("market.team.staffSince", { date: formatDay(member.joinedAt, locale) })}</span>
              </span>
              {member.role === "staff" && (
                <button type="button" onClick={() => setAsk({ kind: "member", id: member.userId, name })} aria-label={`${t("market.team.remove")} ${name}`} className={`${ACTION} text-danger hover:bg-danger/10`}>
                  {t("market.team.remove")}
                </button>
              )}
            </li>
          );
        })}
        {team.invites.map((item) => (
          <li key={item.id} className="flex min-h-[60px] items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block text-[15px] font-medium text-heading">{t("market.team.link")}</span>
              <span className="block text-[13.5px] text-foreground-muted">{t("market.team.expires", { date: formatDay(item.expiresAt, locale) })}</span>
            </span>
            <button type="button" onClick={() => setAsk({ kind: "link", id: item.id })} className={`${ACTION} text-mark hover:bg-highlight`}>
              {t("market.team.revoke")}
            </button>
          </li>
        ))}
      </ul>
      {full ? (
        <p className="mt-3 text-[14px] text-foreground-muted">{t("market.team.full", { count: team.maxTeam })}</p>
      ) : (
        <button type="button" onClick={create} className={`${SECONDARY} mt-3`}>
          {t("market.team.invite")}
        </button>
      )}
      {invite && <InviteDialog invite={invite} shopName={shop?.name ?? ""} onClose={() => setInvite(null)} />}
      <Question
        open={ask !== null}
        title={ask?.kind === "member" ? t("market.team.removeTitle", { name: ask.name }) : t("market.team.revokeTitle")}
        body={t(ask?.kind === "member" ? "market.team.removeBody" : "market.team.revokeBody")}
        confirm={ask?.kind === "member" ? w.remove : t("market.team.revoke")}
        onConfirm={confirm}
        onClose={() => setAsk(null)}
      />
    </div>
  );
}

/** The new link, shown once: Neem keeps no copy of it. */
function InviteDialog({ invite, shopName, onClose }: { invite: Invite; shopName: string; onClose: () => void }) {
  const { t, w, say } = useSeller();
  const link = invite.status === "ready" ? invite.link : null;
  const copy = () => {
    if (!link) return;
    navigator.clipboard
      .writeText(link)
      .then(() => {
        say({ id: "copy", tone: "good", title: w.copied });
        onClose();
      })
      .catch(() => say({ id: "copy", tone: "bad", title: w.copyFailed }));
  };
  return (
    <DialogFrame open onClose={onClose} title={w.linkReady} closeLabel={w.close}>
      <p className="text-[15px] leading-relaxed text-foreground">{w.linkReadyBody}</p>
      <p className="mt-1 text-[14px] text-foreground-muted">{t("market.team.linksHint_other", { count: INVITE_DAYS })}</p>
      {link ? (
        <>
          <input readOnly dir="ltr" value={link} aria-label={t("market.team.link")} onFocus={(event) => event.target.select()} className={`${FIELD} mt-4 text-left text-[14px]`} />
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={copy} className={PRIMARY}>
              {w.copyLink}
            </button>
            <a href={`https://wa.me/?text=${encodeURIComponent(`${t("market.team.shareMessage", { shop: shopName })} ${link}`)}`} target="_blank" rel="noreferrer" className={SECONDARY}>
              WhatsApp
            </a>
          </div>
        </>
      ) : (
        <div role="status" aria-label={t("market.team.making")} className="mt-4 space-y-4">
          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-11 w-40 rounded-full" />
        </div>
      )}
    </DialogFrame>
  );
}
