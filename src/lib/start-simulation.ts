import { router } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { usePlus } from "@/lib/purchases";
import { useRequireAccount } from "@/lib/require-account";

/**
 * Starts a simulation. A guest signs in first and lands in the right place (PLAN.md 7.2).
 * - Without a product (the Simulate tab): the free simulation's guided flow while the account still
 *   has its free credit, else the camera (which checks the credits and the Neem Plus allowance itself).
 * - With a marketplace product's slug (its card or page): no photo to take, the product's facts come
 *   from its listing. The free flow skips the product scan; with Neem Plus it goes straight to the
 *   product's relevance (which finds the skin profile, or asks to describe the skin first). Without
 *   Plus the paywall opens, and an account with no face yet is asked to choose one, as on the camera.
 */
export function useStartSimulation() {
  const { t } = useTranslation();
  const requireAccount = useRequireAccount();
  const isPro = usePlus();
  return useCallback(
    (slug?: string) =>
      requireAccount((account) => {
        if (account.freeSimulation) {
          return router.push({ pathname: "/free-simulation", params: slug ? { listing: slug } : {} });
        }
        if (!slug) return router.push("/scan-product");
        if (!isPro) return router.push("/paywall");
        if (!account.faceModelId) {
          Alert.alert(t("simulationFlow.chooseFaceTitle"), t("simulationFlow.chooseFaceBody"), [
            { text: t("simulation.cancel"), style: "cancel" },
            { text: t("simulationFlow.chooseFace"), onPress: () => router.push("/face-model") },
          ]);
          return;
        }
        router.push({ pathname: "/simulate/relevance", params: { listing: slug } });
      }),
    [requireAccount, isPro, t],
  );
}
