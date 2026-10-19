import { useEffect } from "react";
import { Keyboard, Platform } from "react-native";
import { Easing, useSharedValue, withTiming } from "react-native-reanimated";

/**
 * The keyboard's height, animated alongside it, so what sits above the tab bar can ride on the keyboard
 * while it's open (it covers the tab bar) and settle back when it closes.
 */
export function useKeyboardHeight() {
  const height = useSharedValue(0);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      height.set(withTiming(e.endCoordinates.height, { duration: ios ? e.duration || 250 : 0, easing: Easing.out(Easing.cubic) }));
    });
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", (e) => {
      height.set(withTiming(0, { duration: ios ? e.duration || 250 : 0, easing: Easing.out(Easing.cubic) }));
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [height]);
  return height;
}
