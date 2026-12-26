import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { Share } from "react-native";
import { useCallback, useEffect, useSyncExternalStore } from "react";

import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { ApiError, useApi } from "@/lib/api";
import { aboutShop, useLive } from "@/lib/live";
import type { TeamInvite, TeamMember } from "@/lib/server/marketplace/team";
import type { CreateInviteResponse, TeamResponse } from "@/lib/server/routes/my-shop/team";
import { inviteLink } from "@/shared/marketplace";

export type { TeamInvite, TeamMember };

type Api = ReturnType<typeof useApi>;

// The owner's team screen (PLAN.md 7.2): read once per account, changed optimistically. Removing a
// member or taking a link back shows at once and is sent in the background, tried twice; a new link
// shows as "making the link" in the list until the server gives its token, then the share sheet opens.
type Store = {
  userId: string | null;
  team: { status: "loading" } | { status: "ready"; team: TeamResponse } | { status: "error" };
  /** A link being made (its row waits in place); failed keeps the row with Try again. */
  creating: { status: "idle" } | { status: "creating" } | { status: "failed" };
};

let store: Store = { userId: null, team: { status: "loading" }, creating: { status: "idle" } };
const listeners = new Set<() => void>();
const set = (next: Partial<Store>) => {
  store = { ...store, ...next };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const WEBSITE_URL = process.env.EXPO_PUBLIC_WEBSITE_URL ?? "https://neemai.app";

async function load(api: Api, userId: string) {
  try {
    const team = (await (await api("/api/my-shop/team")).json()) as TeamResponse;
    if (store.userId === userId) set({ team: { status: "ready", team } });
  } catch {
    if (store.userId === userId && store.team.status !== "ready") set({ team: { status: "error" } });
  }
}

/** The owner's team, read when the screen opens; `reload` reads it again (pull to refresh). */
export function useTeam() {
  const api = useApi();
  const { userId } = useAuth();
  const state = useSyncExternalStore(subscribe, () => store);
  useEffect(() => {
    if (userId && store.userId !== userId) {
      set({ userId, team: { status: "loading" }, creating: { status: "idle" } });
      void load(api, userId);
    }
  }, [api, userId]);
  const reload = useCallback(() => (userId ? load(api, userId) : Promise.resolve()), [api, userId]);
  useLive((change) => {
    if (aboutShop(change, "team")) void reload();
  });
  return { team: state.userId === userId ? state.team : ({ status: "loading" } as const), creating: state.creating, reload };
}

const patchTeam = (change: (team: TeamResponse) => TeamResponse) => {
  if (store.team.status === "ready") set({ team: { status: "ready", team: change(store.team.team) } });
};

/** Shares an invitation link with the system sheet (WhatsApp, Messages…). */
async function shareLink(token: string, shopName: string) {
  const link = inviteLink(WEBSITE_URL, token);
  const message = i18n.t("market.team.shareMessage", { shop: shopName });
  try {
    // The link inside the message (not as `url`): on iOS, Copy and some apps take the message alone.
    await Share.share({ message: `${message} ${link}` });
  } catch {
    // Closing the sheet is not a failure; the link stays in the list until it expires.
  }
}

/**
 * Makes a new invitation link and opens the share sheet with it. The link's row shows at once,
 * waiting in place (rule 6); a refusal (team full) or a failure says so with an alert.
 */
export function createInviteSoon(api: Api, shopName: string) {
  const userId = store.userId;
  if (store.creating.status === "creating") return;
  set({ creating: { status: "creating" } });
  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        const { token, invite } = (await (await api("/api/my-shop/team", { method: "POST" })).json()) as CreateInviteResponse;
        if (store.userId !== userId) return;
        patchTeam((team) => ({ ...team, invites: [invite, ...team.invites] }));
        set({ creating: { status: "idle" } });
        await shareLink(token, shopName);
        return;
      } catch (err) {
        if (err instanceof ApiError && err.code === "team_full") {
          set({ creating: { status: "idle" } });
          alerts.warning({ id: "team-invite", title: i18n.t("alerts.teamFull"), message: i18n.t("alerts.teamFullBody") });
          return;
        }
        if (err instanceof ApiError || delay > 0) {
          if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "team" } });
          set({ creating: { status: "failed" } });
          alerts.error({
            id: "team-invite",
            title: i18n.t("alerts.inviteFailed"),
            message: i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody"),
            action: { label: i18n.t("alerts.retry"), onPress: () => createInviteSoon(api, shopName) },
          });
          return;
        }
      }
    }
  })();
}

/** Forgets a failed "making the link" row. */
export function dismissFailedInvite() {
  set({ creating: { status: "idle" } });
}

/** Sends a change in the background, twice at most; puts the team back and alerts if it fails. */
function sendChange(api: Api, path: `/api/${string}`, before: TeamResponse, success: string, failure: string, id: string) {
  alerts.success({ id, title: success });
  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api(path, { method: "DELETE" });
        return;
      } catch (err) {
        if (err instanceof ApiError || delay > 0) {
          if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "team" } });
          if (store.team.status === "ready") set({ team: { status: "ready", team: before } });
          alerts.error({ id, title: failure, message: i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody") });
          return;
        }
      }
    }
  })();
}

/** The owner takes a link back: it leaves the list at once and stops working. */
export function revokeInviteSoon(api: Api, inviteId: string) {
  if (store.team.status !== "ready") return;
  const before = store.team.team;
  patchTeam((team) => ({ ...team, invites: team.invites.filter((invite) => invite.id !== inviteId) }));
  sendChange(api, `/api/my-shop/team/invites/${inviteId}`, before, i18n.t("alerts.inviteRevoked"), i18n.t("alerts.inviteRevokeFailed"), `invite:${inviteId}`);
}

/** The owner removes a staff member: gone from the list at once. */
export function removeMemberSoon(api: Api, member: TeamMember) {
  if (store.team.status !== "ready") return;
  const before = store.team.team;
  patchTeam((team) => ({ ...team, members: team.members.filter((item) => item.userId !== member.userId) }));
  sendChange(
    api,
    `/api/my-shop/team/members/${member.userId}`,
    before,
    i18n.t("alerts.memberRemoved", { name: member.name ?? i18n.t("market.team.member") }),
    i18n.t("alerts.memberRemoveFailed"),
    `member:${member.userId}`,
  );
}
