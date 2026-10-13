import { I18nManager, Platform } from "react-native";

/**
 * Stack options shared by every stack: a quick horizontal slide (new pages come in from the end
 * side, going back slides them out the same way), and no swipe-back gesture: people move through
 * the app with its buttons.
 */
export const SCREEN_TRANSITIONS = {
  // iOS: simple_push is the system slide with a custom duration; it mirrors itself in RTL.
  // Android: the iOS-style slide, which takes the side explicitly.
  animation: Platform.select({
    ios: "simple_push" as const,
    default: I18nManager.isRTL ? ("ios_from_left" as const) : ("ios_from_right" as const),
  }),
  animationDuration: 280,
  gestureEnabled: false,
  fullScreenGestureEnabled: false,
} as const;
