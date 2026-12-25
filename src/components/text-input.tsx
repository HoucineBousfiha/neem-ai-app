import type { Ref } from "react";
import { I18nManager, TextInput as NativeTextInput, type TextInputProps } from "react-native";

// `text-left` flips to the right in Arabic for a Text, but not for what is typed in a field.
const READING_SIDE = { textAlign: I18nManager.isRTL ? "right" : "left" } as const;

// A line height pushes the words of a one-line field below its middle on iOS.
const ONE_LINE = { lineHeight: undefined } as const;

/** The app's text field input: React Native's, with the words, caret and hint on the reading side. */
export function TextInput({ style, className, ref, ...props }: TextInputProps & { ref?: Ref<NativeTextInput> }) {
  const centered = className?.includes("text-center");
  return <NativeTextInput ref={ref} className={className} style={[!centered && READING_SIDE, !props.multiline && ONE_LINE, style]} {...props} />;
}
