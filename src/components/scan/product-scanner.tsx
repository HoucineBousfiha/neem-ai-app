import * as Sentry from "@sentry/react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Image } from "@/components/app-image";
import * as ImagePicker from "expo-image-picker";
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Linking, Pressable, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScanFrame } from "@/components/free-simulation/scan-frame";
import { ShutterButton } from "@/components/free-simulation/shutter-button";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { PrimaryButton } from "@/components/welcome/primary-button";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { alerts } from "@/lib/alerts";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

const SHEET_RADIUS = 30;
const CONTROLS_HEIGHT = 56;
// Corner brackets in design/scan-product-ui-screen.png: a portrait frame, ~78% of the screen wide.
const FRAME_ASPECT = 0.78;
// design/scan-product-bg-img.png (1599×984).
const LEAVES_ASPECT = 1599 / 984;
// How far the top-right cluster sits past the sheet's end edge.
const LEAVES_TOP_PUSH = 44;
// Space between a floating accessory and the sheet below it.
const ACCESSORY_GAP = 12;

/**
 * Photograph a product (or pick a photo from the library): full-bleed camera with a scan frame,
 * and a cream glass sheet holding the capture controls. After a capture the photo replaces the
 * preview until the user keeps it (`onUsePhoto`) or retakes it. The screen that hosts it owns the photo.
 * Used by the free simulation's scan step and by the Scan tab. `accessory` floats just above the
 * sheet while the camera is up (the Scan tab's skin profile card); the sheet is then a little shorter.
 */
export function ProductScanner({
  photo: productPhoto,
  onPhotoChange: setProductPhoto,
  onBack,
  onClose,
  onUsePhoto,
  accessory,
  onCode,
}: {
  photo: ProductPhoto | null;
  onPhotoChange: (photo: ProductPhoto | null) => void;
  /** Shows a back chevron (a step in a flow); without it only the close button is shown. */
  onBack?: () => void;
  /** Absent in the free simulation, which goes one way: no close button. */
  onClose?: () => void;
  onUsePhoto: () => void;
  accessory?: ReactNode;
  /** Reads QR codes in view (the website's hand-over). */
  onCode?: (text: string) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  // Only one camera preview can run at a time: unmount it while another screen is on top.
  const focused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();

  const camera = useRef<CameraView>(null);
  // The torch rather than a capture flash: it also lights the preview, so the label can be framed in the dark.
  const [torch, setTorch] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [accessoryHeight, setAccessoryHeight] = useState(0);

  // The user just tapped "Scan a product", so ask right away rather than behind another tap.
  const undetermined = permission?.status === "undetermined" && permission.canAskAgain;
  useEffect(() => {
    if (undetermined) void requestPermission();
  }, [undetermined, requestPermission]);

  const granted = permission?.granted ?? false;
  const showCamera = focused && granted && !productPhoto;

  async function capture() {
    if (!camera.current || capturing) return;
    setCapturing(true);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.85 });
      setProductPhoto({ uri: picture.uri, width: picture.width, height: picture.height, source: "camera" });
    } catch (error) {
      Sentry.captureException(error);
      alerts.error(t("scanProduct.captureFailed"));
    } finally {
      setCapturing(false);
    }
  }

  // The system photo picker runs out of process, so it needs no photo library permission.
  async function pickFromLibrary() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
      if (result.canceled) return;
      const asset = result.assets[0];
      setProductPhoto({ uri: asset.uri, width: asset.width, height: asset.height, source: "library" });
    } catch (error) {
      Sentry.captureException(error);
      alerts.error(t("scanProduct.galleryFailed"));
    }
  }

  function retake() {
    setCameraReady(false);
    setProductPhoto(null);
  }

  function close() {
    setProductPhoto(null);
    onClose?.();
  }

  // The sheet runs SHEET_RADIUS past the bottom edge so its lower corners never show the camera.
  const sheetTop = viewport.height - Math.max(sheetHeight - SHEET_RADIUS, 0);
  const areaTop = insets.top + CONTROLS_HEIGHT;
  // The accessory shows over the live camera only; the scan frame stays clear of it.
  const showAccessory = !!accessory && !productPhoto;
  const compact = !!accessory;
  const accessorySpace = showAccessory && accessoryHeight > 0 ? accessoryHeight + ACCESSORY_GAP : 0;
  const areaHeight = Math.max(sheetTop - accessorySpace - areaTop - 18, 0);
  const frameHeight = Math.min(areaHeight - 12, (viewport.width * 0.78) / FRAME_ASPECT);
  const frameWidth = frameHeight * FRAME_ASPECT;
  const leavesWidth = viewport.width * 0.95;

  return (
    <View className="flex-1" style={{ backgroundColor: colors.forestDeep }}>
      <StatusBar style="light" />

      {showCamera && (
        <CameraView
          ref={camera}
          style={{ position: "absolute", inset: 0 }}
          facing="back"
          enableTorch={torch}
          mode="picture"
          barcodeScannerSettings={onCode ? { barcodeTypes: ["qr"] } : undefined}
          onBarcodeScanned={onCode ? ({ data }) => onCode(data) : undefined}
          onCameraReady={() => setCameraReady(true)}
          onMountError={(event) => Sentry.captureMessage(`Camera mount error: ${event.message}`)}
        />
      )}
      {productPhoto?.source === "camera" && (
        // Camera shots fill the screen like the preview did.
        <Image
          source={{ uri: productPhoto.uri }}
          accessibilityLabel={t("scanProduct.photoLabel")}
          style={{ position: "absolute", inset: 0 }}
          contentFit="cover"
        />
      )}
      {productPhoto?.source === "library" && (
        // Library photos stay whole, in the space above the sheet; the same photo, blurred, fills
        // the screen behind them, so any shape of photo reads as one full-bleed picture.
        <>
          <Image
            source={{ uri: productPhoto.uri }}
            style={{ position: "absolute", inset: 0, transform: [{ scale: 1.15 }] }}
            contentFit="cover"
            blurRadius={40}
            accessible={false}
          />
          <Image
            source={{ uri: productPhoto.uri }}
            accessibilityLabel={t("scanProduct.photoLabel")}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: insets.top,
              height: (sheetHeight > 0 ? sheetTop : viewport.height) - insets.top,
            }}
            contentFit="contain"
          />
        </>
      )}

      {/* Keeps the status bar and the top controls readable over bright scenes. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: areaTop + 40,
          experimental_backgroundImage: `linear-gradient(to bottom, ${colors.photoShadow} 0%, rgba(0, 0, 0, 0) 100%)`,
        }}
      />

      {sheetHeight > 0 && (
        <View
          className="items-center justify-center px-10"
          style={{ position: "absolute", left: 0, right: 0, top: areaTop, height: areaHeight }}
        >
          {permission && !granted ? (
            <PermissionPrompt
              canAskAgain={permission.canAskAgain}
              onAllow={() => void requestPermission()}
            />
          ) : (
            !productPhoto && <ScanFrame width={frameWidth} height={frameHeight} />
          )}
        </View>
      )}

      <View
        className="flex-row items-center justify-between"
        style={{ position: "absolute", left: 0, right: 0, top: insets.top + 6, paddingHorizontal: 18 }}
      >
        {onBack ? (
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={t("freeSimulation.back")}
            onPress={onBack}
            directional
          />
        ) : (
          <View />
        )}
        {onClose ? <GlassIconButton icon={{ ios: "xmark", android: "close" }} label={t("scanProduct.close")} onPress={close} /> : <View />}
      </View>

      {showAccessory && sheetHeight > 0 && (
        <View
          onLayout={(e) => setAccessoryHeight(e.nativeEvent.layout.height)}
          style={{ position: "absolute", left: 16, right: 16, bottom: viewport.height - sheetTop + ACCESSORY_GAP }}
        >
          {accessory}
        </View>
      )}

      <GlassSurface
        tone="photo"
        radius={SHEET_RADIUS}
        onLayout={(e) => setSheetHeight(e.nativeEvent.layout.height)}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: -SHEET_RADIUS,
          paddingTop: compact ? 22 : 28,
          paddingBottom: insets.bottom + SHEET_RADIUS + (compact ? 6 : 14),
        }}
      >
        <View
          pointerEvents="none"
          style={{ position: "absolute", inset: 0, borderRadius: SHEET_RADIUS, overflow: "hidden" }}
        >
          {/* The image's two clusters, each through its own window: the bottom one stays at the
              start corner (under Gallery), the top one is pushed toward the end edge, clear of the text. */}
          <LeavesWindow width={leavesWidth} side="start" offset={0} />
          <LeavesWindow width={leavesWidth} side="end" offset={-LEAVES_TOP_PUSH} />
        </View>

        <View className="px-8">
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="text-center font-sans-semibold text-[23px] leading-[30px] tracking-[-0.3px] text-heading"
          >
            {t(productPhoto ? "scanProduct.reviewTitle" : "scanProduct.title")}
          </Text>
          <Text
            maxFontSizeMultiplier={1.3}
            className={`${compact ? "mt-1.5" : "mt-2"} text-center font-sans text-[16px] leading-[23px] text-foreground-muted`}
          >
            {t(productPhoto ? "scanProduct.reviewSubtitle" : "scanProduct.subtitle")}
          </Text>
        </View>

        {productPhoto ? (
          <View className={`${compact ? "mt-5" : "mt-6"} gap-3 px-6`}>
            <PrimaryButton label={t("scanProduct.usePhoto")} onPress={onUsePhoto} />
            <Pressable accessibilityRole="button" onPress={retake}>
              {({ pressed }) => (
                <View
                  className={`h-[50px] items-center justify-center rounded-full ${GLASS_LITE}`}
                  style={{ opacity: pressed ? 0.7 : 1 }}
                >
                  <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[17px] text-heading">
                    {t("scanProduct.retake")}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        ) : (
          <View className={`${compact ? "mt-4" : "mt-6"} flex-row items-center justify-between px-10`}>
            <SheetAction
              icon={{ ios: "photo", android: "image" }}
              label={t("scanProduct.gallery")}
              hint={t("scanProduct.galleryHint")}
              onPress={() => void pickFromLibrary()}
            />
            <ShutterButton
              label={t("scanProduct.capture")}
              disabled={!showCamera || !cameraReady || capturing}
              onPress={() => void capture()}
            />
            <SheetAction
              icon={torch ? { ios: "bolt.fill", android: "flash_on" } : { ios: "bolt.slash", android: "flash_off" }}
              label={t("scanProduct.flash")}
              hint={t(torch ? "scanProduct.flashOffHint" : "scanProduct.flashOnHint")}
              selected={torch}
              disabled={!showCamera}
              onPress={() => setTorch((on) => !on)}
            />
          </View>
        )}
      </GlassSurface>
    </View>
  );
}

/**
 * Half of the leaves image: the window covers one side of the image (where one cluster is) and
 * clips the other. `offset` moves the image along that side's edge, negative going past it.
 * Mirrored in RTL so the clusters follow the layout.
 */
function LeavesWindow({ width, side, offset }: { width: number; side: "start" | "end"; offset: number }) {
  const colors = useThemeColors();
  const height = width / LEAVES_ASPECT;

  return (
    <View
      style={{ position: "absolute", [side]: 0, bottom: SHEET_RADIUS, width: width / 2, height, overflow: "hidden" }}
    >
      <Image
        source={remoteImages.scanProductLeaves(width)}
        style={{
          position: "absolute",
          [side]: offset,
          top: 0,
          width,
          height,
          opacity: colors.leavesOpacity * 0.6,
          transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined,
        }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
    </View>
  );
}

/** Icon over a short label, either side of the shutter. */
function SheetAction({
  icon,
  label,
  hint,
  onPress,
  selected,
  disabled = false,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  hint: string;
  onPress: () => void;
  /** For toggles (the flash): announced to screen readers and drawn in the brand green when on. */
  selected?: boolean;
  disabled?: boolean;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      hitSlop={10}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View className="w-[72px] items-center gap-2" style={{ opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }}>
          <SymbolView name={icon} size={30} weight="regular" tintColor={selected ? colors.mark : colors.heading} />
          <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-left font-sans-medium text-[15px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** Shown in place of the preview until the camera is allowed; a denied permission can only change in Settings. */
function PermissionPrompt({ canAskAgain, onAllow }: { canAskAgain: boolean; onAllow: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <View className="items-center">
      <SymbolView name={{ ios: "camera", android: "photo_camera" }} size={40} tintColor={colors.onPhoto} />
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.2}
        className="mt-4 text-center font-sans-semibold text-[20px] leading-[26px] text-on-photo"
      >
        {t("scanProduct.permissionTitle")}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        className="mt-2 text-center font-sans text-[16px] leading-[23px] text-on-photo/80"
      >
        {t(canAskAgain ? "scanProduct.permissionBody" : "scanProduct.permissionDeniedBody")}
      </Text>
      <Pressable
        accessibilityRole="button"
        className="mt-6"
        onPress={canAskAgain ? onAllow : () => void Linking.openSettings()}
      >
        {({ pressed }) => (
          <GlassSurface
            tone="photo"
            radius={999}
            className="h-12 justify-center px-7"
            style={{ transform: [{ scale: pressed ? 0.97 : 1 }] }}
          >
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[17px] text-heading">
              {t(canAskAgain ? "scanProduct.permissionAllow" : "scanProduct.openSettings")}
            </Text>
          </GlassSurface>
        )}
      </Pressable>
    </View>
  );
}
