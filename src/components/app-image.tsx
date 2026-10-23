import { Image as ExpoImage, type ImageErrorEventData, type ImageProps } from "expo-image";
import { useEffect, useState } from "react";

import { useThemeColors } from "@/theme/colors";

// A dropped connection often recovers within a moment: one more try after it.
const RETRY_MS = 1500;

/** The image a source points to, as a string, so a new object for the same image isn't a change. */
function sourceKey(source: ImageProps["source"]): string {
  if (source == null) return "";
  if (typeof source === "string" || typeof source === "number") return String(source);
  if (Array.isArray(source)) return source.map(sourceKey).join("|");
  return typeof source === "object" && "uri" in source ? String(source.uri) : JSON.stringify(source);
}

/**
 * expo-image's Image, made calm when a photo fails to load (a network blip, a deleted or expired
 * file): it tries once more, then keeps the image's place and shape filled with the studio tone
 * (light and dark) instead of a blank hole. Same props and statics as expo-image's.
 */
function AppImage(props: ImageProps) {
  const colors = useThemeColors();
  const key = sourceKey(props.source);
  const [failure, setFailure] = useState<{ key: string; attempt: number; gaveUp: boolean }>({ key, attempt: 0, gaveUp: false });
  // A new image starts fresh.
  const current = failure.key === key ? failure : { key, attempt: 0, gaveUp: false };

  useEffect(() => {
    if (current.attempt !== 1 || current.gaveUp) return;
    // Remounting (a new React key below) loads it again.
    const timer = setTimeout(() => setFailure({ key, attempt: 2, gaveUp: false }), RETRY_MS);
    return () => clearTimeout(timer);
  }, [current.attempt, current.gaveUp, key]);

  const onError = (event: ImageErrorEventData) => {
    props.onError?.(event);
    setFailure((f) => {
      const now = f.key === key ? f : { key, attempt: 0, gaveUp: false };
      return now.attempt === 0 ? { key, attempt: 1, gaveUp: false } : { key, attempt: now.attempt, gaveUp: true };
    });
  };

  if (current.gaveUp) {
    return <ExpoImage {...props} source={null} placeholder={null} style={[props.style, { backgroundColor: colors.studio }]} />;
  }
  return <ExpoImage key={`${key}#${current.attempt === 2 ? 2 : 0}`} {...props} onError={onError} />;
}

export const Image = Object.assign(AppImage, {
  prefetch: ExpoImage.prefetch,
  clearMemoryCache: ExpoImage.clearMemoryCache,
  clearDiskCache: ExpoImage.clearDiskCache,
});
