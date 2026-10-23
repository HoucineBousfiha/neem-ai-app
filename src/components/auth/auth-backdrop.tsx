import MaskedView from "@react-native-masked-view/masked-view";
import { Image } from "@/components/app-image";
import { I18nManager, useWindowDimensions, View } from "react-native";

import { authBackdropSize, remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

// Source image: face in profile on the right, looking left (sized by authBackdropSize).
// Nose tip on the source image (fraction of its width) and where it lands on screen (fraction of screen width).
const NOSE_X = 0.568;
const NOSE_ON_SCREEN_X = 0.54;
// Scan frame around the face, as fractions of the image.
const FRAME = { left: 0.577, right: 0.929, top: 0.29, bottom: 0.644 };
// Lifts the photo so the face sits beside the headline rather than below it.
const LIFT = 0.029;

/**
 * Full-bleed leaf-and-face photo with a scan frame around the face. In RTL the
 * whole backdrop mirrors so the face sits at the end edge and looks toward the copy.
 */
export function AuthBackdrop() {
  const colors = useThemeColors();
  const viewport = useWindowDimensions();
  const { width, height } = viewport;

  const { width: imageWidth, height: imageHeight } = authBackdropSize(viewport);
  const left = Math.min(0, Math.max(width - imageWidth, width * NOSE_ON_SCREEN_X - NOSE_X * imageWidth));
  const top = -LIFT * height;

  return (
    <View
      pointerEvents="none"
      // Laid out LTR, then mirrored as a whole in RTL; otherwise Yoga's left/right swap would mirror it twice.
      style={{
        position: "absolute",
        inset: 0,
        direction: "ltr",
        transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined,
      }}
    >
      {/* Blurred full-bleed copy fills the strip below the framed photo with the same soft greens. */}
      <Image
        source={remoteImages.authBackdropBlur()}
        style={{ position: "absolute", inset: 0 }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
      <MaskedView
        style={{ position: "absolute", left, top, width: imageWidth, height: imageHeight }}
        maskElement={
          <View
            style={{ flex: 1, experimental_backgroundImage: "linear-gradient(to bottom, #000 0%, #000 82%, #0000 100%)" }}
          />
        }
      >
        <Image
          source={remoteImages.authBackdrop(viewport)}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          cachePolicy="memory-disk"
          priority="high"
        />
      </MaskedView>
      {/* Darkens the copy side and the top so cream text stays readable; deeper in dark mode. */}
      <View
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: colors.photoScrim,
          experimental_backgroundImage: [
            "linear-gradient(to right, rgba(2, 22, 11, 0.45) 0%, rgba(2, 22, 11, 0) 60%)",
            "linear-gradient(to bottom, rgba(2, 22, 11, 0.25) 0%, rgba(2, 22, 11, 0) 25%)",
          ].join(", "),
        }}
      />
      <ScanFrame
        left={left + FRAME.left * imageWidth}
        right={left + FRAME.right * imageWidth}
        top={top + FRAME.top * imageHeight}
        bottom={top + FRAME.bottom * imageHeight}
      />
    </View>
  );
}

const ARM = 20;
const STROKE = 1.5;

/** Four open corners around the face, like a camera's focus frame. */
function ScanFrame({ left, right, top, bottom }: { left: number; right: number; top: number; bottom: number }) {
  const colors = useThemeColors();
  const corner = { position: "absolute", width: ARM, height: ARM, borderColor: colors.onPhoto } as const;

  return (
    <View style={{ position: "absolute", left, top, width: right - left, height: bottom - top, opacity: 0.9 }}>
      <View style={[corner, { left: 0, top: 0, borderLeftWidth: STROKE, borderTopWidth: STROKE }]} />
      <View style={[corner, { right: 0, top: 0, borderRightWidth: STROKE, borderTopWidth: STROKE }]} />
      <View style={[corner, { left: 0, bottom: 0, borderLeftWidth: STROKE, borderBottomWidth: STROKE }]} />
      <View style={[corner, { right: 0, bottom: 0, borderRightWidth: STROKE, borderBottomWidth: STROKE }]} />
    </View>
  );
}
