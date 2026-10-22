import { holdWidgetIntent } from "@/lib/widgets/intents";
import { parseWidgetUrl } from "@/lib/widgets/model";

/**
 * Links the system opens the app with. Widget links (`neemaiapp://widget/…`) are held for the root
 * layout, which opens them once the session and account are ready (useWidgetLinks); routing them
 * here would race the sign-in guards. The app then starts (or stays) where it is. Other links go on
 * to Expo Router unchanged.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    const intent = parseWidgetUrl(path);
    if (!intent) return path;
    holdWidgetIntent(intent);
    // A launch starts at the app's first screen; a running app ignores an empty path.
    return initial ? "/" : "";
  } catch {
    return initial ? "/" : "";
  }
}
