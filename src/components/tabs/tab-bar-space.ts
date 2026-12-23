import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The Android glass tab bar: its height, and how far above the bottom safe area it floats. */
export const ANDROID_BAR_HEIGHT = 60;
export const ANDROID_BAR_OFFSET = 12;

/** The floating Neem Plus button (both platforms): its size, and on iOS its lift above the window's bottom safe area (just over the native bar). */
export const NEEM_PLUS_BUTTON_SIZE = 58;
export const NEEM_PLUS_BUTTON_LIFT = 58;

/** How far what floats over Android's glass bar moves down while the bar slides away on scroll. */
export const TAB_BAR_DROP = ANDROID_BAR_HEIGHT + 12;

/**
 * Room kept above the bottom safe area so a tab's content ends clear of the tab bar and of the
 * Neem Plus button floating over its end. iOS: inside native tab screens the bottom safe area
 * already includes the native bar, so this only clears the button. Android: the glass bar and the
 * button above it.
 */
export const TAB_BAR_SPACE = Platform.OS === "ios" ? 72 : ANDROID_BAR_OFFSET + ANDROID_BAR_HEIGHT + 12 + NEEM_PLUS_BUTTON_SIZE;

/** Bottom space a scrolling tab screen leaves inside its content, so the end clears the tab bar. */
export function useTabBarSpace() {
  return useSafeAreaInsets().bottom + TAB_BAR_SPACE;
}
