import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  I18nManager,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { DAYS, LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

// The track is inset from the card's content edges so the end labels sit centered over their ticks.
const TRACK_INSET = 24;
const LABEL_WIDTH = 72;
const LOCK_ROOM = 18;
const THUMB = 24;
const TICK = 7;
export const SNAP_SPRING = { damping: 18, stiffness: 190, mass: 0.7 };

/**
 * Glass timeline card: Day 0 / 30 / 60 / 90 over a track. Dragging scrubs `progress` continuously
 * (the faces crossfade); releasing snaps to the nearest day, carried a little by a flick.
 * Tapping anywhere on the track jumps there. Runs from the start edge, so it flips in RTL.
 * Days in `locked` (Neem Plus) carry a small lock beside their label.
 */
export function DaySlider({
  progress,
  index,
  locked,
}: {
  progress: SharedValue<number>;
  /** The day nearest to `progress`. */
  index: number;
  locked?: boolean[];
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const rtl = I18nManager.isRTL;
  // Width in React state lays out the labels, ticks and touch math; the shared copy is what the
  // animated styles read on the UI thread.
  const [width, setWidth] = useState(0);
  const trackWidth = Math.max(width - TRACK_INSET * 2, 1);
  const measured = useSharedValue(0);
  const dragging = useSharedValue(false);
  // Last touch sample, for the release velocity.
  const last = useRef({ x: 0, time: 0, velocity: 0 });
  // The track area's left edge on screen: touches are read from pageX (see onGrant).
  const area = useRef<View>(null);
  const originX = useRef(0);

  const track = () => {
    "worklet";
    return Math.max(measured.get() - TRACK_INSET * 2, 1);
  };
  const toProgress = (x: number) => {
    const fromStart = rtl ? width - x : x;
    return Math.min(
      LAST_FRAME,
      Math.max(0, ((fromStart - TRACK_INSET) / trackWidth) * LAST_FRAME),
    );
  };

  // Touch handling like the welcome compare (BeforeAfterPreview): the plain responder system (never
  // refusing to hand a touch over, so a stale responder can't block the screen). Position from pageX
  // minus the area's screen edge, not locationX: locationX is measured against whichever layer is
  // under the finger (the moving thumb, the fill), so it drifts against the drag.
  const touchX = (e: GestureResponderEvent) =>
    e.nativeEvent.pageX - originX.current;
  const onGrant = (e: GestureResponderEvent) => {
    const x = touchX(e);
    last.current = { x, time: e.nativeEvent.timestamp, velocity: 0 };
    dragging.set(true);
    progress.set(withTiming(toProgress(x), { duration: 160 }));
  };
  const onMove = (e: GestureResponderEvent) => {
    const x = touchX(e);
    const { timestamp } = e.nativeEvent;
    const dt = timestamp - last.current.time;
    // Pixels per millisecond, from the start edge.
    const velocity =
      dt > 0
        ? ((x - last.current.x) / dt) * (rtl ? -1 : 1)
        : last.current.velocity;
    last.current = { x, time: timestamp, velocity };
    // A very short timing rather than a raw set: values set from JS are only painted on the next
    // React render, animations every frame. It also smooths the scrub a little.
    progress.set(withTiming(toProgress(x), { duration: 60 }));
  };
  const onRelease = () => {
    dragging.set(false);
    // Snap from where the finger lifted, not progress.get(): after a quick tap the jump animation
    // hasn't moved yet, so the thumb would snap straight back. A flick carries it on a little.
    const velocity = (last.current.velocity * 1000 * LAST_FRAME) / trackWidth;
    const target = Math.min(
      LAST_FRAME,
      Math.max(0, Math.round(toProgress(last.current.x) + velocity * 0.12)),
    );
    progress.set(withSpring(target, SNAP_SPRING));
  };

  const dir = rtl ? -1 : 1;
  const fillStyle = useAnimatedStyle(() => ({
    width: (progress.get() / LAST_FRAME) * track(),
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          dir *
          (TRACK_INSET + (progress.get() / LAST_FRAME) * track() - THUMB / 2),
      },
      { scale: withSpring(dragging.get() ? 1.18 : 1, SNAP_SPRING) },
    ],
  }));

  return (
    <GlassSurface
      radius={24}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("simulation.timelineLabel")}
      accessibilityHint={t("simulation.timelineHint")}
      accessibilityValue={{ text: t(locked?.[index] ? "simulation.lockedDay" : "simulation.day", { day: DAYS[index] }) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        const next = Math.min(
          LAST_FRAME,
          Math.max(
            0,
            index + (e.nativeEvent.actionName === "increment" ? 1 : -1),
          ),
        );
        progress.set(withSpring(next, SNAP_SPRING));
      }}
      style={{ paddingHorizontal: 18 }}
    >
      <View
        className="h-[92px]"
        pointerEvents="box-only"
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        onResponderTerminate={onRelease}
        ref={area}
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
          measured.set(e.nativeEvent.layout.width);
          area.current?.measureInWindow((x) => {
            originX.current = x;
          });
        }}
      >
        {width > 0 && (
          <>
            {DAYS.map((day, i) => {
              const selected = i === index;
              // Room for the lock (locked days are inner days, away from the card's edges).
              const labelWidth = locked?.[i] ? LABEL_WIDTH + LOCK_ROOM : LABEL_WIDTH;
              return (
                <View
                  key={day}
                  className="absolute top-[20px] flex-row items-center justify-center gap-1"
                  style={{
                    start:
                      TRACK_INSET +
                      (i / LAST_FRAME) * trackWidth -
                      labelWidth / 2,
                    width: labelWidth,
                  }}
                >
                  {locked?.[i] && (
                    <SymbolView
                      name={{ ios: "lock.fill", android: "lock" }}
                      size={11}
                      tintColor={selected ? colors.heading : colors.foregroundMuted}
                    />
                  )}
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                    className={`text-center text-[16px] ${
                      selected
                        ? "font-sans-semibold text-heading"
                        : "font-sans text-foreground-muted"
                    }`}
                  >
                    {t("simulation.day", { day })}
                  </Text>
                </View>
              );
            })}

            {/* Track, its forest fill up to the thumb, and a tick under each day. */}
            <View
              className="absolute h-[3px] rounded-full bg-foreground/15"
              style={{ top: 60, start: TRACK_INSET, width: trackWidth }}
            />
            <Animated.View
              className="absolute h-[3px] rounded-full"
              style={[
                { top: 60, start: TRACK_INSET, backgroundColor: colors.mark },
                fillStyle,
              ]}
            />
            {DAYS.map((day, i) => (
              <Tick
                key={day}
                index={i}
                progress={progress}
                start={TRACK_INSET + (i / LAST_FRAME) * trackWidth}
              />
            ))}

            <Animated.View
              className="absolute rounded-full"
              style={[
                {
                  top: 61.5 - THUMB / 2,
                  start: 0,
                  width: THUMB,
                  height: THUMB,
                  // Forest jewel ringed in the glass's own solid color so it lifts off the track
                  // (mark → brand: deep forest in light mode, sage to forest in dark mode).
                  experimental_backgroundImage: `linear-gradient(180deg, ${colors.mark} 0%, ${colors.brand} 100%)`,
                  borderWidth: 3,
                  borderColor: colors.glassSolid,
                  boxShadow: [
                    {
                      offsetX: 0,
                      offsetY: 3,
                      blurRadius: 8,
                      spreadDistance: -1,
                      color: colors.shadow,
                    },
                  ],
                },
                thumbStyle,
              ]}
            />
          </>
        )}
      </View>
    </GlassSurface>
  );
}

/** Tick under a day: muted ahead of the thumb, forest once the thumb has reached it. */
function Tick({
  index,
  progress,
  start,
}: {
  index: number;
  progress: SharedValue<number>;
  start: number;
}) {
  const colors = useThemeColors();
  const reachedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.get(),
      [index - 0.15, index],
      [0, 1],
      "clamp",
    ),
  }));

  return (
    <View
      className="absolute rounded-full bg-foreground/25"
      style={{
        top: 61.5 - TICK / 2,
        start: start - TICK / 2,
        width: TICK,
        height: TICK,
      }}
    >
      <Animated.View
        className="absolute inset-0 rounded-full"
        style={[{ backgroundColor: colors.mark }, reachedStyle]}
      />
    </View>
  );
}
