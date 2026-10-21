import { useUser } from "@clerk/expo";
import { useIsFocused, useNavigation } from "expo-router";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
  ZoomOut,
} from "react-native-reanimated";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { ProfileButton } from "@/components/profile/profile-button";
import { useInbox } from "@/lib/notifications/inbox";
import { displayFirstName } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";

/**
 * Top row of the main tabs: the avatar (opens the profile page) with a greeting at the start,
 * and the menu button at the end. Rows follow the layout direction, so Arabic mirrors it.
 */
export function TabHeader() {
  const { t } = useTranslation();
  const { user } = useUser();
  const navigation = useNavigation();
  const colors = useThemeColors();
  // Unread notifications light up the menu button (the inbox is kept fresh by the main layout).
  const { unread } = useInbox();

  const name = displayFirstName(user);

  return (
    <View className="flex-row items-center gap-3">
      <ProfileButton />
      <View className="flex-1">
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          className="text-left font-display text-[20px] leading-[26px] text-heading"
        >
          {name ? t("home.greeting", { name }) : t("home.greetingNoName")}
        </Text>
        <RotatingMessage />
      </View>
      <View>
        <GlassIconButton
          icon={{ ios: "line.3.horizontal", android: "menu" }}
          label={unread > 0 ? t("menu.openUnread") : t("menu.open")}
          size={44}
          // Bubbles up to the side menu around the tabs (DrawerActions.openDrawer() isn't exported).
          onPress={() => navigation.dispatch({ type: "OPEN_DRAWER" })}
        />
        {/* Unread notifications: a small red light on the button, an invitation to open the menu. */}
        {unread > 0 && (
          <Animated.View
            entering={ZoomIn.springify().damping(14)}
            exiting={ZoomOut.duration(160)}
            pointerEvents="none"
            className="absolute end-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-canvas"
            style={{ backgroundColor: colors.danger }}
          />
        )}
      </View>
    </View>
  );
}

const MESSAGES = ["m1", "m2", "m3", "m4", "m5", "m6"] as const;
const HOLD_MS = 6000;
const TYPE_MS = 45;
const ERASE_MS = 18;
const PAUSE_MS = 350;

/**
 * The line under the greeting: an assistant-style typewriter. It types a short, friendly message,
 * holds it, erases it and types the next one, with a blinking caret at the end of the line.
 * Paused while its tab is out of sight (another tab, or a screen pushed over it): every tab stays
 * mounted, and a typewriter ticking behind the screen in use would cost it frames.
 */
function RotatingMessage() {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const focused = useIsFocused();
  const messages = MESSAGES.map((key) => t(`home.messages.${key}`));
  // Split by code point so accented letters and Arabic characters are typed whole.
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState<"typing" | "holding" | "erasing">("typing");

  const chars = Array.from(messages[index]);

  useEffect(() => {
    if (!focused) return;
    if (reduceMotion) {
      const id = setTimeout(() => setIndex((i) => (i + 1) % MESSAGES.length), HOLD_MS);
      return () => clearTimeout(id);
    }
    let delay: number;
    let step: () => void;
    if (phase === "typing") {
      if (shown < chars.length) {
        // A little jitter makes the rhythm feel typed rather than mechanical.
        delay = TYPE_MS + Math.random() * 40;
        step = () => setShown((n) => n + 1);
      } else {
        delay = 0;
        step = () => setPhase("holding");
      }
    } else if (phase === "holding") {
      delay = HOLD_MS;
      step = () => setPhase("erasing");
    } else if (shown > 0) {
      delay = ERASE_MS;
      step = () => setShown((n) => n - 1);
    } else {
      delay = PAUSE_MS;
      step = () => {
        setIndex((i) => (i + 1) % MESSAGES.length);
        setPhase("typing");
      };
    }
    const id = setTimeout(step, delay);
    return () => clearTimeout(id);
  }, [phase, shown, chars.length, reduceMotion, index, focused]);

  const text = reduceMotion ? messages[index] : chars.slice(0, shown).join("");

  return (
    <View className="flex-row items-center">
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        accessibilityLabel={messages[index]}
        className="shrink text-left font-sans text-[13px] text-foreground-muted"
      >
        {/* A zero-width space keeps the line height while the text is empty. */}
        {text || "\u200B"}
      </Text>
      {reduceMotion || !focused ? null : <Caret />}
    </View>
  );
}

/** Thin blinking caret after the typed text; it follows the layout direction, so Arabic puts it on the left. */
function Caret() {
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(withTiming(0, { duration: 450 }), withTiming(1, { duration: 450 })),
      -1,
    );
    return () => cancelAnimation(opacity);
  }, [opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View style={style} className="ms-0.5 h-[14px] w-[1.5px] rounded-full bg-foreground-muted" />;
}
