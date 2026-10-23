import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";

import { ErrorScreen } from "@/components/states/error-state";
import { useAccount } from "@/lib/account";

/**
 * A link to a screen that doesn't exist (an old or mistyped neemaiapp:// link): Neem's calm "not
 * found" card instead of the router's default page, with the way to where the user belongs now
 * (the welcome when signed out, the free simulation while it's open, else Home).
 */
export default function NotFound() {
  const { t } = useTranslation();
  const { isSignedIn } = useAuth();
  const { state } = useAccount();

  const home = () => {
    if (!isSignedIn) return router.replace("/");
    if (state.status === "ready" && state.account.freeSimulation) return router.replace("/free-simulation");
    router.replace("/home");
  };

  return (
    <ErrorScreen
      reason="notFound"
      title={t("states.missingTitle")}
      body={t("states.missingBody")}
      onBack={home}
      backLabel={t("states.goHome")}
    />
  );
}
