import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Room kept above the bottom safe area so content clears the floating tab bar (native on iOS, glass on Android). */
export const TAB_BAR_SPACE = 72;

/** Bottom space a scrolling tab screen leaves inside its content, so the end clears the tab bar. */
export function useTabBarSpace() {
  return useSafeAreaInsets().bottom + TAB_BAR_SPACE;
}

/**
 * iOS: Scan is a round glass button floating just above the native tab bar's end (the native bar
 * can't set it apart). Android: it's the separate round button at the end of the glass tab bar.
 */
export const FLOATING_SCAN = Platform.OS === "ios";
export const SCAN_BUTTON_SIZE = 58;
/** How far above the window's bottom safe area the floating Scan button's bottom edge sits: just over the native bar. */
export const SCAN_BUTTON_LIFT = 58;
/** Space between the floating Scan button and what shares its line (the assistant's message field). */
export const SCAN_BUTTON_GAP = 12;
/**
 * On the Assistant tab the disclaimer sits under the message field, so the field and the Scan
 * button beside it rise by this much (the line's height and its margin).
 */
export const ASSISTANT_NOTE_SPACE = 22;
