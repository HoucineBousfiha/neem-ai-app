import { I18nManager, Platform } from "react-native";

/**
 * Stack options shared by every stack: a horizontal slide (new pages come in from the end side,
 * going back slides them out the same way), and no swipe-back gesture: people move through the app
 * with its buttons.
 */
export const SCREEN_TRANSITIONS = {
  // iOS: the system push, with its edge shadow and the page below dimming and drifting aside, so
  // the change of page reads clearly on the light pages; it mirrors itself in RTL.
  // Android: the iOS-style slide, which takes the side explicitly.
  animation: Platform.select({
    ios: "default" as const,
    default: I18nManager.isRTL ? ("ios_from_left" as const) : ("ios_from_right" as const),
  }),
  // Android's slide (the iOS system push keeps its own timing).
  animationDuration: 280,
  gestureEnabled: false,
  fullScreenGestureEnabled: false,
} as const;

/**
 * A step-by-step flow (Open your shop, Add a product): over the whole screen, no tab bar, rising from
 * the bottom like a task of its own, and no swipe to dismiss, so a half-filled form isn't lost.
 */
export const STEP_FLOW = {
  presentation: "fullScreenModal",
  animation: "slide_from_bottom",
  gestureEnabled: false,
} as const;
