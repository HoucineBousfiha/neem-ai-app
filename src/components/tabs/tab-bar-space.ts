import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Bottom space a tab's content leaves so its end clears the tab bar. iOS: the native bar floats over
 * the page, and inside a tab the bottom safe area already includes it. Android: the bar has its own
 * room under the page, so nothing is hidden.
 */
export function useTabBarSpace() {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === "ios" ? bottom : 0;
}
