import { Image } from "@/components/app-image";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DemoPlayer } from "@/components/demo/demo-player";
import { DemoSkeleton } from "@/components/demo/demo-skeleton";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

// Opened from a link or after a reload there is nothing under it: the guards pick the right screen.
const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

// The close button's room at the end of the tour's header (44 + 16 margin + 8 gap).
const CLOSE_ROOM = 68;

/** The screen's cream canvas with the leaves, faint so the tour stays the focus. */
function Backdrop() {
  const colors = useThemeColors();
  const viewport = useWindowDimensions();
  return (
    <View pointerEvents="none" className="absolute inset-0 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity * 0.5 }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
    </View>
  );
}

/**
 * "How Neem works": a short animated tour of the six steps (choose a face, describe the skin, AI
 * analysis, scan a product, the Day 0–90 simulation, the routine). Slides up from Welcome, before
 * signing in, and from the profile's Demo button. A skeleton in the tour's layout shows until the
 * page is drawn, then fades away as step 1 starts.
 */
export default function Demo() {
  const { t } = useTranslation();
  const safe = useSafeAreaInsets();
  const insets = { top: safe.top + 8, bottom: safe.bottom + 12, end: CLOSE_ROOM - 16 };
  const [ready, setReady] = useState(false);
  const [skeletonGone, setSkeletonGone] = useState(false);

  const skeleton = useAnimatedStyle(() => ({ opacity: withTiming(ready ? 0 : 1, { duration: 320 }) }));

  return (
    <View className="flex-1">
      <Backdrop />
      <DemoPlayer
        insets={insets}
        onReady={() => {
          setReady(true);
          setTimeout(() => setSkeletonGone(true), 400);
        }}
      />
      {!skeletonGone && (
        <Animated.View pointerEvents={ready ? "none" : "auto"} className="absolute inset-0" style={skeleton}>
          <Backdrop />
          <DemoSkeleton insets={insets} />
        </Animated.View>
      )}
      <View className="absolute end-4" style={{ top: insets.top }}>
        <GlassIconButton icon={{ ios: "xmark", android: "close" }} label={t("demo.close")} size={44} onPress={close} />
      </View>
    </View>
  );
}
