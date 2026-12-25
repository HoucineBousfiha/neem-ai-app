import { Tabs } from "expo-router/js-tabs";
import { View } from "react-native";

import { CartTabTarget } from "@/components/tabs/cart-tab-target";
import { TabBar } from "@/components/tabs/tab-bar";

/**
 * Main tabs on Android (and any non-iOS fallback): JS tabs over a plain bar that never moves, with
 * Home, Categories, Simulate, Cart and Profile. iOS uses the system's own tab bar in
 * `_layout.ios.tsx`; keep the two in step.
 */
export default function TabsLayout() {
  return (
    <View className="flex-1">
      <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: "none" }}>
        <Tabs.Screen name="home" />
        <Tabs.Screen name="explore" />
        <Tabs.Screen name="simulate" />
        <Tabs.Screen name="basket" />
        <Tabs.Screen name="account" />
      </Tabs>
      <CartTabTarget />
    </View>
  );
}
