import { router } from "expo-router";
import { Tabs } from "expo-router/js-tabs";

import { GlassTabBar } from "@/components/tabs/glass-tab-bar";

/**
 * Main tabs on Android (and any non-iOS fallback): JS tabs with the floating glass tab bar.
 * iOS uses native Liquid Glass tabs in `_layout.ios.tsx`.
 */
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} />}
      screenOptions={{ headerShown: false, animation: "fade" }}
    >
      <Tabs.Screen name="home" />
      {/* Scan opens the camera over the app instead of switching tabs, like on iOS. */}
      <Tabs.Screen
        name="scan"
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.push("/scan-product");
          },
        }}
      />
      <Tabs.Screen name="history" />
    </Tabs>
  );
}
