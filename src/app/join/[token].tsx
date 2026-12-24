import { type Href, router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { ApiError, useApi } from "@/lib/api";
import { shopInitials, useCatalog } from "@/lib/marketplace/catalog";
import { useMyShop } from "@/lib/marketplace/my-shop";
import { useRequireAccount } from "@/lib/require-account";
import type { InvitePreviewResponse } from "@/lib/server/routes/shop-invites/[token]";
import type { AcceptInviteResponse } from "@/lib/server/routes/shop-invites/[token]/accept";
import { isInviteToken } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

type Closed = "used" | "expired" | "not_found";

/**
 * An invitation to a shop's team (PLAN.md 7.2), opened from the link the owner shared. Shows the
 * shop and what staff do; Join the team asks for an account first (guest-first), then joins in
 * place: the card waits where it is, and My shop opens once the server says yes.
 */
export default function JoinShop() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const requireAccount = useRequireAccount();
  const { token } = useLocalSearchParams<{ token: string }>();
  const valid = isInviteToken(token);
  const { state } = useCatalog<InvitePreviewResponse>(valid ? `/api/shop-invites/${token}` : null);
  const { shop: myShop, reload: reloadMyShop } = useMyShop();
  const [joining, setJoining] = useState(false);
  const [closed, setClosed] = useState<Closed | null>(valid ? null : "not_found");

  const preview = state.status === "ready" ? state.data : null;
  const shut: Closed | null = closed ?? (state.status === "error" && state.notFound ? "not_found" : preview && preview.state !== "open" ? preview.state : null);
  const current = myShop.status === "ready" ? myShop.shop : null;
  const sameShop = !!current && !!preview && current.slug === preview.shop.slug;

  const join = () =>
    requireAccount(async () => {
      setJoining(true);
      try {
        const response = await api(`/api/shop-invites/${token}/accept`, { method: "POST" });
        const { shopName } = (await response.json()) as AcceptInviteResponse;
        await reloadMyShop();
        router.replace("/my-shop" as Href);
        alerts.success({ id: "join-shop", title: t("alerts.joinedShop", { shop: shopName }), message: t("alerts.joinedShopBody") });
      } catch (err) {
        setJoining(false);
        const code = err instanceof ApiError ? err.code : null;
        if (code === "invite_used" || code === "invite_expired" || (err instanceof ApiError && err.status === 404)) {
          setClosed(code === "invite_used" ? "used" : code === "invite_expired" ? "expired" : "not_found");
          return;
        }
        if (code === "has_shop") {
          void reloadMyShop();
          alerts.warning({ id: "join-shop", title: t("alerts.joinHasShop"), message: t("alerts.joinHasShopBody") });
          return;
        }
        alerts.error({
          id: "join-shop",
          title: t(code === "team_full" ? "alerts.joinTeamFull" : "alerts.joinFailed"),
          message: code === "team_full" ? undefined : t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody"),
          action: code === "team_full" ? undefined : { label: t("alerts.retry"), onPress: join },
        });
      }
    });

  const canJoin = !!preview && !shut && !current && !joining;

  return (
    <Subpage
      title={t("market.join.title")}
      backLabel={t("market.myShop.back")}
      footer={canJoin ? <PrimaryButton label={t("market.join.join")} icon={{ ios: "person.badge.plus", android: "person_add" }} onPress={join} /> : undefined}
    >
      {shut ? (
        <View className="mt-7">
          <ErrorState
            reason="notFound"
            icon={{ ios: "clock.badge.xmark", android: "link_off" }}
            title={t(`market.join.closed.${shut}`)}
            body={t("market.join.closedBody")}
            onBack={() => router.replace("/home")}
            backLabel={t("market.join.home")}
          />
        </View>
      ) : !preview ? (
        state.status === "error" ? (
          <View className="mt-7">
            <ErrorState onRetry={state.retry} />
          </View>
        ) : (
          <SkeletonGroup label={t("simulationFlow.loading")} className="mt-7 gap-4">
            <Skeleton height={210} radius={26} />
          </SkeletonGroup>
        )
      ) : (
        <>
          <GlassSurface radius={26} className="mt-6 p-5">
            <View className="flex-row items-center gap-3.5">
              <View
                className="h-14 w-14 items-center justify-center rounded-full"
                style={{ experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }}
              >
                <Text maxFontSizeMultiplier={1.1} className="font-display text-[20px] text-white">
                  {shopInitials(preview.shop.name)}
                </Text>
              </View>
              <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-display text-[21px] leading-[27px] text-heading">
                {t("market.join.invited", { shop: preview.shop.name })}
              </Text>
            </View>
            {joining ? (
              <View accessibilityLiveRegion="polite" className="mt-5 flex-row items-center gap-3">
                <PulseDots color={colors.mark} />
                <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[15px] text-foreground-muted">
                  {t("market.join.joining", { shop: preview.shop.name })}
                </Text>
              </View>
            ) : (
              <View className="mt-5 gap-3">
                <Point icon={{ ios: "shippingbox", android: "inventory_2" }} text={t("market.join.pointProducts")} />
                <Point icon={{ ios: "bag", android: "shopping_bag" }} text={t("market.join.pointOrders")} />
                <Point icon={{ ios: "lock", android: "lock" }} text={t("market.join.pointOwner")} />
              </View>
            )}
          </GlassSurface>

          {current && !joining && (
            <GlassSurface radius={22} elevated={false} className="mt-4 p-4">
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] leading-[22px] text-foreground">
                {sameShop ? t("market.join.alreadyHere") : t("market.join.otherShop", { shop: current.name })}
              </Text>
              <View className="mt-3">
                <PrimaryButton label={t("market.join.openMyShop")} onPress={() => router.replace("/my-shop" as Href)} />
              </View>
            </GlassSurface>
          )}
        </>
      )}
    </Subpage>
  );
}

function Point({ icon, text }: { icon: SymbolViewProps["name"]; text: string }) {
  const colors = useThemeColors();
  return (
    <View className="flex-row gap-3">
      <SymbolView name={icon} size={16} tintColor={colors.mark} style={{ marginTop: 2 }} />
      <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[15px] leading-[21px] text-foreground">
        {text}
      </Text>
    </View>
  );
}
