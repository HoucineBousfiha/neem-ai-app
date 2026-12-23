import type { ReactNode } from "react";
import { Platform, View } from "react-native";
import { ScrollViewMarker } from "react-native-screens/experimental";

/**
 * Wraps a tab's main scroll view, so the native iOS tab bar knows which scroll it follows (it
 * shrinks on the way down and comes back on the way up, `minimizeBehavior="onScrollDown"`).
 * The marker is experimental in react-native-screens; elsewhere this is a plain view.
 */
export function TabScrollMarker({ children }: { children: NonNullable<ReactNode> }) {
  if (Platform.OS !== "ios") return <View style={{ flex: 1 }}>{children}</View>;
  return <ScrollViewMarker style={{ flex: 1 }}>{children}</ScrollViewMarker>;
}
