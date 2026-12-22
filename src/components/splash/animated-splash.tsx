import { useEventListener } from "expo";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useVideoPlayer, VideoView } from "expo-video";
import { useColorScheme } from "nativewind";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { remoteImages } from "@/lib/remote-images";
import { palette } from "@/theme/colors";

// Frame 0 of each video is the plain splash background, the same color as the native splash
// (app.json) in that appearance, so the handoff is invisible. The native splash follows the device
// appearance; when the app is set to the other one, this fade softens the switch.
SplashScreen.setOptions({ fade: true, duration: 250 });
// The video streams from ImageKit on the first launch and plays from the device cache after that.
// Once the app is ready, wait at most this long for its first frame, then skip it.
const FIRST_FRAME_BUDGET_MS = 1200;
// Ceiling on playback (the video is 2.75 s), in case it stalls on a slow network.
const PLAYBACK_LIMIT_MS = 4000;
const FADE_MS = 320;

// "The splash is lifting": screens rendered underneath it start their entrance on this, so it plays
// where the user can see it instead of behind the splash (useSplashDone).
let splashDone = false;
const splashListeners = new Set<() => void>();
function markSplashDone() {
  if (splashDone) return;
  splashDone = true;
  splashListeners.forEach((listener) => listener());
}
function subscribeSplash(listener: () => void) {
  splashListeners.add(listener);
  return () => splashListeners.delete(listener);
}

/** True once the launch splash has started to fade (and for the rest of the app's life). */
export function useSplashDone() {
  return useSyncExternalStore(subscribeSplash, () => splashDone);
}

/**
 * Launch animation over the app: plays the Neem splash video once, then fades into the app as soon
 * as both the video has ended and `ready` is true. The light (cream) or dark (forest) video follows
 * the app's appearance: Light, Dark, or the device's under System. The app renders underneath
 * meanwhile, so it is warm when revealed. Never holds launch: errors, a slow first download and
 * Reduce Motion skip the video and fade from the plain background.
 */
export function AnimatedSplash({ ready, children }: { ready: boolean; children: ReactNode }) {
  const [visible, setVisible] = useState(true);

  return (
    <>
      {children}
      {visible && <SplashOverlay ready={ready} onFinish={() => setVisible(false)} />}
    </>
  );
}

type Phase = "waiting" | "playing" | "done";

function SplashOverlay({ ready, onFinish }: { ready: boolean; onFinish: () => void }) {
  const reduceMotion = useReducedMotion();
  // Fixed at launch, so the video never swaps halfway through.
  const { colorScheme } = useColorScheme();
  const [scheme] = useState<"light" | "dark">(colorScheme === "dark" ? "dark" : "light");
  const [phase, setPhase] = useState<Phase>(reduceMotion ? "done" : "waiting");
  const [budgetOver, setBudgetOver] = useState(false);
  const opacity = useSharedValue(1);

  // Unmounted with the overlay, which releases the player.
  const player = useVideoPlayer(reduceMotion ? null : { uri: remoteImages.splashVideo(scheme), useCaching: true }, (p) => {
    p.muted = true;
    p.loop = false;
    // Silent: never pause music the user is already playing.
    p.audioMixingMode = "mixWithOthers";
    p.play();
  });

  const finishVideo = () => setPhase("done");
  useEventListener(player, "playToEnd", finishVideo);
  useEventListener(player, "statusChange", ({ status }) => {
    if (status === "error") finishVideo();
  });

  useEffect(() => {
    const timer = setTimeout(() => setBudgetOver(true), FIRST_FRAME_BUDGET_MS);
    return () => clearTimeout(timer);
  }, []);

  // Skip a video that hasn't started by the time the app is ready and the budget is spent.
  const skipped = phase === "waiting" && ready && budgetOver;
  const videoDone = phase === "done" || skipped;

  useEffect(() => {
    if (skipped) player.pause();
  }, [skipped, player]);

  useEffect(() => {
    if (phase !== "playing") return;
    const timer = setTimeout(finishVideo, PLAYBACK_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  // The native splash stays up until the video shows its first frame, or until the video is skipped:
  // the overlay underneath is the same color, so either way the swap can't be seen.
  useEffect(() => {
    if (phase !== "waiting" || skipped) SplashScreen.hide();
  }, [phase, skipped]);

  // Leave once the video has ended and the app is ready. If the app is still loading, the last frame
  // (the full logo) holds, which reads as intentional.
  useEffect(() => {
    if (!videoDone || !ready) return;
    markSplashDone();
    opacity.value = withTiming(0, { duration: FADE_MS }, (finished) => {
      if (finished) scheduleOnRN(onFinish);
    });
  }, [videoDone, ready, opacity, onFinish]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: palette[scheme].splash }, fade]}>
      {/* Icons that read on the splash background. Re-keyed when the app mounts underneath, so it
          stays the last-mounted status bar (the one that wins) until the overlay is gone. */}
      <StatusBar key={ready ? "app" : "launch"} style={scheme === "dark" ? "light" : "dark"} />
      {!reduceMotion && (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          allowsVideoFrameAnalysis={false}
          // Android: "cover" in a view overlapping others can draw out of bounds with the default surface.
          surfaceType="textureView"
          // A frame that arrives after the video was skipped is ignored: the fade has already begun.
          onFirstFrameRender={() => {
            if (phase === "waiting" && !skipped) setPhase("playing");
          }}
        />
      )}
    </Animated.View>
  );
}
