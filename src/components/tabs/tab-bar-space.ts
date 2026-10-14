import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Room kept above the bottom safe area so content clears the floating tab bar (native on iOS, glass on Android). */
export const TAB_BAR_SPACE = 72;

/** Bottom space a scrolling tab screen leaves inside its content, so the end clears the tab bar. */
export function useTabBarSpace() {
  return useSafeAreaInsets().bottom + TAB_BAR_SPACE;
}
