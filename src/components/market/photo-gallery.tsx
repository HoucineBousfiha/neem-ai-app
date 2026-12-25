import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Modal, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { Image } from "@/components/app-image";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { categoryIcon } from "@/components/market/category-icon";
import { PullStretch } from "@/components/refresh/neem-refresh";
import { imageKitUrl } from "@/lib/imagekit";
import type { ProductDetail } from "@/lib/marketplace/catalog";
import { useThemeColors } from "@/theme/colors";

const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;

/** A sideways pager's offsets run from the left edge, where Arabic has the last photo: the same swap both ways. */
const fromLeft = (index: number, count: number) => (I18nManager.isRTL ? count - 1 - index : index);
const offsetOf = (index: number, width: number, count: number) => fromLeft(index, count) * width;
const pageOf = (event: NativeSyntheticEvent<NativeScrollEvent>, width: number, count: number) =>
  fromLeft(Math.min(count - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width))), count);

/**
 * A product's photos at the top of its page, swiped sideways, with a counter and the AI Simulate
 * badge. A tap opens them full screen, where they zoom. Without photos: the category's icon.
 */
export function PhotoGallery({ product, width, height, topInset, pull }: { product: ProductDetail; width: number; height: number; topInset: number; pull: SharedValue<number> }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const pager = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const [viewing, setViewing] = useState(false);
  const images = product.images;
  const close = (at: number) => {
    setViewing(false);
    setPage(at);
    pager.current?.scrollTo({ x: offsetOf(at, width, images.length), animated: false });
  };
  return (
    <View style={{ height }}>
      <PullStretch pull={pull} height={height} style={{ backgroundColor: colors.stage }}>
        {images.length > 0 ? (
          <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(event) => setPage(pageOf(event, width, images.length))}>
            {images.map((image, index) => (
              <Pressable
                key={image.path}
                accessibilityRole="imagebutton"
                accessibilityLabel={t("market.product.openPhoto", { index: index + 1, count: images.length })}
                onPress={() => {
                  setPage(index);
                  setViewing(true);
                }}
                // Under the status bar, so a dark photo never hides the clock.
                style={{ width, height, paddingTop: topInset }}
              >
                <Image source={{ uri: imageKitUrl(image.path, { width }) }} style={{ width, height: height - topInset }} contentFit="contain" />
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <View className="flex-1 items-center justify-center" style={{ paddingTop: topInset }}>
            <SymbolView name={categoryIcon(product.category.icon)} size={width * 0.22} weight="ultraLight" tintColor={colors.mark} style={{ marginBottom: 12 }} />
          </View>
        )}
      </PullStretch>
      {images.length > 1 && (
        <View pointerEvents="none" className="absolute bottom-4 end-4 rounded-full px-2.5 py-1" style={{ backgroundColor: colors.marketCard }}>
          <Counter page={page} count={images.length} />
        </View>
      )}
      {product.simulatable ? (
        <View pointerEvents="none" className="absolute bottom-4 start-4 rounded-full px-2.5 py-1.5" style={{ backgroundColor: colors.marketBadge }}>
          <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[12px] text-heading">
            {t("market.card.aiSimulate")}
          </Text>
        </View>
      ) : null}
      {viewing && <PhotoViewer images={images} start={page} onClose={close} />}
    </View>
  );
}

/** "2/5", always read left to right. */
function Counter({ page, count }: { page: number; count: number }) {
  return (
    <Text maxFontSizeMultiplier={1.1} className="text-center font-sans-semibold text-[12px] text-heading" style={{ writingDirection: "ltr" }}>
      {page + 1}/{count}
    </Text>
  );
}

/** The photos over the whole screen: swipe between them, pinch or double tap to zoom. */
function PhotoViewer({ images, start, onClose }: { images: ProductDetail["images"]; start: number; onClose: (page: number) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pager = useRef<ScrollView>(null);
  const placed = useRef(false);
  const [page, setPage] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => onClose(page)}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.stage }}>
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          // A zoomed photo moves under the finger instead of turning the page.
          scrollEnabled={!zoomed}
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={() => {
            if (placed.current) return;
            placed.current = true;
            pager.current?.scrollTo({ x: offsetOf(start, width, images.length), animated: false });
          }}
          onMomentumScrollEnd={(event) => setPage(pageOf(event, width, images.length))}
        >
          {images.map((image, index) => (
            <ZoomablePhoto
              key={image.path}
              uri={imageKitUrl(image.path, { width: width * 2 })}
              label={t("market.product.gallery", { index: index + 1, count: images.length })}
              width={width}
              height={height}
              active={index === page}
              onZoom={setZoomed}
            />
          ))}
        </ScrollView>
        <View pointerEvents="box-none" className="absolute end-0 start-0 top-0 flex-row items-center justify-between px-4" style={{ paddingTop: insets.top + 8 }}>
          <GlassIconButton icon={{ ios: "xmark", android: "close" }} label={t("market.product.closePhotos")} size={44} onPress={() => onClose(page)} />
          {images.length > 1 && (
            <View pointerEvents="none" className="rounded-full px-3 py-1.5" style={{ backgroundColor: colors.marketCard }}>
              <Counter page={page} count={images.length} />
            </View>
          )}
          {/* Keeps the counter in the middle. */}
          <View style={{ width: 44 }} />
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function ZoomablePhoto({
  uri,
  label,
  width,
  height,
  active,
  onZoom,
}: {
  uri: string;
  label: string;
  width: number;
  height: number;
  active: boolean;
  onZoom: (zoomed: boolean) => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const scale = useSharedValue(1);
  const from = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fromX = useSharedValue(0);
  const fromY = useSharedValue(0);

  const report = (on: boolean) => {
    setZoomed(on);
    onZoom(on);
  };
  /** Keeps the photo's edges from coming inside the screen. */
  const clamp = (value: number, size: number, at: number) => {
    "worklet";
    const room = (size * (at - 1)) / 2;
    return Math.min(room, Math.max(-room, value));
  };
  const zoomTo = (to: number) => {
    "worklet";
    scale.set(withTiming(to, { duration: 200 }));
    x.set(withTiming(clamp(x.get(), width, to), { duration: 200 }));
    y.set(withTiming(clamp(y.get(), width, to), { duration: 200 }));
    scheduleOnRN(report, to > 1);
  };

  const pinch = Gesture.Pinch()
    .enabled(active)
    .onStart(() => {
      from.set(scale.get());
    })
    .onUpdate((event) => {
      scale.set(Math.min(MAX_ZOOM, Math.max(0.8, from.get() * event.scale)));
    })
    .onEnd(() => {
      zoomTo(scale.get() < 1.1 ? 1 : scale.get());
    });
  const pan = Gesture.Pan()
    .enabled(zoomed)
    .onStart(() => {
      fromX.set(x.get());
      fromY.set(y.get());
    })
    .onUpdate((event) => {
      x.set(clamp(fromX.get() + event.translationX, width, scale.get()));
      y.set(clamp(fromY.get() + event.translationY, width, scale.get()));
    });
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(350)
    .onEnd(() => {
      zoomTo(scale.get() > 1 ? 1 : DOUBLE_TAP_ZOOM);
    });

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));
  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
      <View className="items-center justify-center overflow-hidden" style={{ width, height }}>
        <Animated.View style={style}>
          <Image source={{ uri }} accessibilityLabel={label} style={{ width, height: width }} contentFit="contain" />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
