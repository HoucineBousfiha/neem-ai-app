import { Tabs } from "expo-router/js-tabs";
import { View } from "react-native";

import { GlassTabBar } from "@/components/tabs/glass-tab-bar";
import { NeemPlusButton } from "@/components/tabs/neem-plus-button";

/**
 * Main tabs on Android (and any non-iOS fallback): JS tabs with the floating glass tab bar holding
 * Home, Explore, Simulate, Cart and Profile, and the Neem Plus button floating above its end.
 * iOS uses native Liquid Glass tabs in `_layout.ios.tsx`; keep the two in step.
 */
export default function TabsLayout() {
  return (
    <View className="flex-1">
      <Tabs tabBar={(props) => <GlassTabBar {...props} />} screenOptions={{ headerShown: false, animation: "fade" }}>
        <Tabs.Screen name="home" />
        <Tabs.Screen name="explore" />
        <Tabs.Screen name="simulate" />
        <Tabs.Screen name="cart" />
        <Tabs.Screen name="account" />
      </Tabs>
      <NeemPlusButton />
    </View>
  );
}
