import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useSyncExternalStore } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { Image } from "@/components/app-image";
import { MARK } from "@/components/brand/neem-mark-paths";
import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { landHaptic } from "@/lib/haptics";
import { imageKitUrl } from "@/lib/imagekit";
import { cartBounce, type Flight, getFlights, landFlight, type Point, subscribeFlights } from "@/lib/marketplace/cart-flight";
import { palette } from "@/theme/colors";

// The add to cart story (src/lib/marketplace/cart-flight.ts), drawn over every screen. Taps pass
// through it. Laid out left to right whatever the language: its points are window coordinates.

const TOKEN = 46; // the flying product photo
const CRADLE = 112; // the mark that forms around the cart

const FLY_MS = 560;
const LEAVES_AT = 300;
const GOODS_AT = 520;
const FOLD_AT = 1180;
const FOLD_MS = 320;

export function CartFlightLayer() {
  const flights = useSyncExternalStore(subscribeFlights, getFlights);
  const reduce = useReducedMotion();
  return (
    <View pointerEvents="none" style={styles.layer}>
      {flights.map((flight) =>
        flight.to === undefined ? null : reduce ? (
          <QuietLanding key={flight.id} id={flight.id} />
        ) : (
          <FlightView key={flight.id} flight={flight} to={flight.to} />
        ),
      )}
    </View>
  );
}

function land(id: number) {
  landHaptic();
  cartBounce.set(withSequence(withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 9, stiffness: 260 })));
  const quiet = getFlights().find((flight) => flight.id === id)?.quiet;
  landFlight(id);
  if (quiet) return;
  // Said once it's in (the same alert refreshed for each add), with the way to the cart.
  alerts.success({
    id: "cart-added",
    title: i18n.t("alerts.addedToCart"),
    action: { label: i18n.t("alerts.viewCart"), onPress: () => router.navigate("/cart") },
    quiet: true,
  });
}

/** Reduce Motion: no flight, only the cart's bounce as the count goes up. */
function QuietLanding({ id }: { id: number }) {
  useEffect(() => {
    land(id);
  }, [id]);
  return null;
}

function FlightView({ flight, to }: { flight: Flight; to: Point }) {
  const { colorScheme } = useColorScheme();
  const colors = colorScheme === "dark" ? palette.dark : palette.light;
  const at = to;
  const size = CRADLE;
  // The cradle forms beside the cart, whole on screen (a header's cart sits near the edge), and its
  // fold carries it into the cart.
  const screen = useWindowDimensions();
  const edge = size / 2 + 12;
  const stage = {
    x: Math.min(Math.max(at.x, edge), screen.width - edge),
    y: Math.min(Math.max(at.y, edge), screen.height - edge),
  };

  const fly = useSharedValue(0);
  const leaves = useSharedValue(0);
  const dropper = useSharedValue(0);
  const pump = useSharedValue(0);
  const fold = useSharedValue(0);

  useEffect(() => {
    fly.set(withTiming(1, { duration: FLY_MS, easing: Easing.bezier(0.45, 0, 0.25, 1) }));
    leaves.set(withDelay(LEAVES_AT, withSpring(1, { damping: 13, stiffness: 120, mass: 0.9 })));
    dropper.set(withDelay(GOODS_AT, withSpring(1, { damping: 11, stiffness: 180 })));
    pump.set(withDelay(GOODS_AT + 90, withSpring(1, { damping: 11, stiffness: 180 })));
    fold.set(
      withDelay(
        FOLD_AT,
        withTiming(1, { duration: FOLD_MS, easing: Easing.in(Easing.cubic) }, (done) => {
          if (done) scheduleOnRN(land, flight.id);
        }),
      ),
    );
  }, [to, flight.id, fly, leaves, dropper, pump, fold]);

  // The token's arc: a quadratic curve that rises above both ends, so it's thrown rather than slid.
  const from = flight.from;
  const control = { x: (from.x + stage.x) / 2, y: Math.min(from.y, stage.y) - 140 };
  const token = useAnimatedStyle(() => {
    const t = fly.get();
    const u = 1 - t;
    const x = u * u * from.x + 2 * u * t * control.x + t * t * stage.x;
    const y = u * u * from.y + 2 * u * t * control.y + t * t * stage.y;
    return {
      opacity: interpolate(t, [0, 0.08, 0.82, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: x - TOKEN / 2 },
        { translateY: y - TOKEN / 2 },
        { scale: interpolate(t, [0, 0.15, 1], [0.6, 1.08, 0.5]) },
        { rotate: `${interpolate(t, [0, 1], [-12, 10])}deg` },
      ],
    };
  });

  // The cradle: a cream disc with the mark forming on it, then folding into the cart.
  const cradle = useAnimatedStyle(() => {
    const f = fold.get();
    return {
      opacity: interpolate(f, [0, 0.7, 1], [1, 1, 0]),
      transform: [
        { translateX: stage.x + (at.x - stage.x) * f - size / 2 },
        { translateY: stage.y + (at.y - stage.y) * f - size / 2 },
        { scale: interpolate(f, [0, 1], [1, 0.22]) },
      ],
    };
  });
  const disc = useAnimatedStyle(() => {
    const l = leaves.get();
    return { opacity: Math.min(1, l * 1.4), transform: [{ scale: interpolate(l, [0, 1], [0.3, 1]) }] };
  });
  const leaf = { leaves, size, colors };
  return (
    <>
      <Animated.View style={[styles.cradle, { width: size, height: size }, cradle]}>
        <Animated.View
          style={[
            styles.disc,
            { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.canvas, borderColor: colors.marketCardEdge, shadowColor: colors.shadow },
            disc,
          ]}
        />
        <Goods value={dropper} d={MARK.dropper} size={size} fill={colors.markBottle} />
        <Goods value={pump} d={MARK.pump} size={size} fill={colors.markBottle} />
        <Leaf {...leaf} d={MARK.upper} from={90} />
        <Leaf {...leaf} d={MARK.lower} from={55} />
        <Leaf {...leaf} d={MARK.big} from={-70} />
      </Animated.View>
      <Animated.View style={[styles.token, { shadowColor: colors.shadow }, token]}>
        <View style={[styles.tokenFace, { backgroundColor: colors.marketCard, borderColor: colors.canvas }]}>
          {flight.imagePath ? (
            <Image source={{ uri: imageKitUrl(flight.imagePath, { width: TOKEN * 2 }) }} style={styles.photo} contentFit="contain" accessible={false} />
          ) : (
            <View style={[styles.photo, { backgroundColor: colors.markLeafLo }]} />
          )}
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, direction: "ltr", zIndex: 1000, elevation: 1000 },
  token: {
    position: "absolute",
    left: 0,
    top: 0,
    width: TOKEN,
    height: TOKEN,
    shadowOpacity: 1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  tokenFace: { flex: 1, borderRadius: TOKEN / 2, borderWidth: 2, overflow: "hidden" },
  photo: { width: "100%", height: "100%" },
  cradle: { position: "absolute", left: 0, top: 0 },
  disc: {
    position: "absolute",
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 1,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
  },
  part: { position: "absolute", alignItems: "center", justifyContent: "center" },
});

type Colors = typeof palette.light;

/** One of the mark's parts, drawn full size on its own layer so it can move on its own. */
function MarkPart({ d, size, fill, gradient }: { d: string; size: number; fill?: string; gradient?: Colors }) {
  return (
    <Svg width={size * 0.82} height={size * 0.82} viewBox="8 8 240 240">
      {gradient && (
        <Defs>
          <LinearGradient id="leaf" x1="40" y1="90" x2="200" y2="250" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={gradient.markLeafHi} />
            <Stop offset="1" stopColor={gradient.markLeafLo} />
          </LinearGradient>
        </Defs>
      )}
      <Path d={d} fill={gradient ? "url(#leaf)" : fill} />
    </Svg>
  );
}

/** A leaf: sweeps in from its own angle and closes into the basket. */
function Leaf({ leaves, size, colors, d, from }: { leaves: SharedValue<number>; size: number; colors: Colors; d: string; from: number }) {
  const style = useAnimatedStyle(() => {
    const l = leaves.get();
    return {
      opacity: Math.min(1, l * 2),
      transform: [{ rotate: `${interpolate(l, [0, 1], [from, 0])}deg` }, { scale: interpolate(l, [0, 1], [0.55, 1]) }],
    };
  });
  return (
    <Animated.View style={[styles.part, { width: size, height: size }, style]}>
      <MarkPart d={d} size={size} gradient={colors} />
    </Animated.View>
  );
}

/** A product (the mark's dropper or pump): drops into the leaves. */
function Goods({ value, size, d, fill }: { value: SharedValue<number>; size: number; d: string; fill: string }) {
  const style = useAnimatedStyle(() => {
    const g = value.get();
    return { opacity: Math.min(1, g * 2.5), transform: [{ translateY: interpolate(g, [0, 1], [-size * 0.4, 0]) }] };
  });
  return (
    <Animated.View style={[styles.part, { width: size, height: size }, style]}>
      <MarkPart d={d} size={size} fill={fill} />
    </Animated.View>
  );
}
