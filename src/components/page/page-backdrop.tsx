import { View } from "react-native";

/**
 * The plain canvas behind pages: products, words and buttons are what the eye should land on. The
 * leaves belong to the welcome and sign-in screens, where they are the picture.
 */
export function PageBackdrop() {
  return <View pointerEvents="none" className="absolute inset-0 bg-canvas" />;
}
