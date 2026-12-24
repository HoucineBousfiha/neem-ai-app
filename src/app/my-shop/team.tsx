import { useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, View } from "react-native";

import { ListGroup, ListRow } from "@/components/menu/list-group";
import { Subpage } from "@/components/menu/subpage";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { useMyShop } from "@/lib/marketplace/my-shop";
import { createInviteSoon, dismissFailedInvite, removeMemberSoon, revokeInviteSoon, type TeamMember, useTeam } from "@/lib/marketplace/team";
import { INVITE_DAYS } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/**
 * The shop's team (PLAN.md 7.2), for its owner: who works for the shop, the invitation links still
 * waiting, and Invite staff, which makes a link and opens the share sheet. Staff run products,
 * prices, stock and orders; only the owner changes the shop, its team and its badge.
 */
export default function TeamScreen() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const { team, creating, reload } = useTeam();
  const { shop } = useMyShop();
  const shopName = shop.status === "ready" ? (shop.shop?.name ?? "") : "";
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const current = team.status === "ready" ? team.team : null;
  const waiting = (current?.invites.length ?? 0) + (creating.status === "creating" ? 1 : 0);
  const full = current ? current.members.length + waiting >= current.maxTeam : false;

  const confirmRemove = (member: TeamMember) =>
    Alert.alert(t("market.team.removeTitle", { name: member.name ?? t("market.team.member") }), t("market.team.removeBody"), [
      { text: t("market.team.cancel"), style: "cancel" },
      { text: t("market.team.remove"), style: "destructive", onPress: () => removeMemberSoon(api, member) },
    ]);
  const confirmRevoke = (id: string) =>
    Alert.alert(t("market.team.revokeTitle"), t("market.team.revokeBody"), [
      { text: t("market.team.cancel"), style: "cancel" },
      { text: t("market.team.revoke"), style: "destructive", onPress: () => revokeInviteSoon(api, id) },
    ]);
  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { day: "numeric", month: "long" });

  return (
    <Subpage
      title={t("market.team.title")}
      subtitle={shopName || undefined}
      backLabel={t("market.myShop.back")}
      onRefresh={reload}
      footer={
        current ? (
          <View>
            {full && (
              <Text maxFontSizeMultiplier={1.3} className="mb-2 text-center font-sans-medium text-[13px] text-foreground-muted">
                {t("market.team.full", { count: current.maxTeam })}
              </Text>
            )}
            <PrimaryButton
              label={t("market.team.invite")}
              icon={{ ios: "person.badge.plus", android: "person_add" }}
              disabled={full || creating.status === "creating"}
              onPress={() => createInviteSoon(api, shopName)}
            />
          </View>
        ) : undefined
      }
    >
      <Text maxFontSizeMultiplier={1.3} className="mt-4 px-2 text-left font-sans text-[15px] leading-[22px] text-foreground">
        {t("market.team.intro")}
      </Text>

      {team.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-7 gap-4">
          <Skeleton height={140} radius={24} />
          <Skeleton height={80} radius={24} />
        </SkeletonGroup>
      ) : team.status === "error" || !current ? (
        <View className="mt-7">
          <ErrorState title={t("market.team.loadFailed")} onRetry={() => void reload()} />
        </View>
      ) : (
        <>
          <ListGroup title={t("market.team.members", { count: current.members.length, max: current.maxTeam })}>
            {current.members.map((member) => (
              <ListRow
                key={member.userId}
                leading={<Avatar name={member.name} owner={member.role === "owner"} />}
                label={`${member.name ?? t("market.team.member")}${member.you ? ` ${t("market.team.you")}` : ""}`}
                hint={member.role === "owner" ? t("market.team.owner") : t("market.team.staffSince", { date: day(member.joinedAt) })}
                control={
                  member.role === "staff" ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`${t("market.team.remove")} ${member.name ?? ""}`} hitSlop={8} onPress={() => confirmRemove(member)} className="active:opacity-60">
                      <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px]" style={{ color: colors.danger }}>
                        {t("market.team.remove")}
                      </Text>
                    </Pressable>
                  ) : undefined
                }
              />
            ))}
          </ListGroup>

          <ListGroup title={t("market.team.links")}>
            {creating.status === "creating" && (
              <ListRow icon={{ ios: "link", android: "link" }} label={t("market.team.making")} control={<PulseDots color={colors.mark} />} />
            )}
            {creating.status === "failed" && (
              <ListRow
                icon={{ ios: "exclamationmark.circle", android: "error" }}
                label={t("market.team.makeFailed")}
                control={
                  <View className="flex-row items-center gap-4">
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={dismissFailedInvite} className="active:opacity-60">
                      <SymbolView name={{ ios: "xmark", android: "close" }} size={14} tintColor={colors.foregroundMuted} />
                    </Pressable>
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={() => createInviteSoon(api, shopName)} className="active:opacity-60">
                      <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-brand">
                        {t("market.myShop.tryAgain")}
                      </Text>
                    </Pressable>
                  </View>
                }
              />
            )}
            {current.invites.map((invite) => (
              <ListRow
                key={invite.id}
                icon={{ ios: "link", android: "link" }}
                label={t("market.team.link")}
                hint={t("market.team.expires", { date: day(invite.expiresAt) })}
                control={
                  <Pressable accessibilityRole="button" hitSlop={8} onPress={() => confirmRevoke(invite.id)} className="active:opacity-60">
                    <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-brand">
                      {t("market.team.revoke")}
                    </Text>
                  </Pressable>
                }
              />
            ))}
            {waiting === 0 && creating.status !== "failed" && <ListRow icon={{ ios: "link", android: "link" }} label={t("market.team.noLinks")} hint={t("market.team.linksHint", { count: INVITE_DAYS })} />}
          </ListGroup>
          {waiting > 0 && (
            <Text maxFontSizeMultiplier={1.3} className="mt-3 px-2 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
              {t("market.team.linksHint", { count: INVITE_DAYS })}
            </Text>
          )}
        </>
      )}
    </Subpage>
  );
}

function Avatar({ name, owner }: { name: string | null; owner: boolean }) {
  const colors = useThemeColors();
  const initials = name
    ? name
        .split(/\s+/)
        .map((part) => Array.from(part)[0] ?? "")
        .join("")
        .slice(0, 2)
        .toLocaleUpperCase()
    : null;
  return (
    <View
      className={`h-10 w-10 items-center justify-center rounded-full ${owner ? "" : "bg-accent/25 dark:bg-accent/40"}`}
      style={owner ? { experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` } : undefined}
    >
      {initials ? (
        <Text maxFontSizeMultiplier={1.1} className={`font-sans-semibold text-[14px] ${owner ? "text-white" : "text-mark"}`}>
          {initials}
        </Text>
      ) : (
        <SymbolView name={{ ios: "person.fill", android: "person" }} size={16} tintColor={owner ? "#FFFFFF" : colors.mark} />
      )}
    </View>
  );
}
