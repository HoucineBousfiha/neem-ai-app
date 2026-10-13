import { Stack } from "expo-router";

import { SCREEN_TRANSITIONS } from "@/theme/transitions";

// Always open on the Pro features, then the plans.
export const unstable_settings = { initialRouteName: "index" };

/** The paywall: what Neem Pro includes (index), then the plans. Presented over the app, closable from both steps. */
export default function PaywallLayout() {
  return <Stack screenOptions={{ headerShown: false, ...SCREEN_TRANSITIONS }} />;
}
