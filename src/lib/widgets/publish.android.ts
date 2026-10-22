import { requestWidgetUpdate } from "react-native-android-widget";

import { ANDROID_WIDGETS, renderNeemWidget } from "@/widgets/android/widgets";

import { readPendingFile, writePendingFile, writeSnapshotFile } from "./files";
import type { WidgetSnapshot } from "./model";

/** Ticks made on the Daily Routine widget that the server doesn't have yet (the account's only). */
export async function readWidgetTicks(userId: string): Promise<Record<string, boolean>> {
  const pending = readPendingFile();
  return pending?.userId === userId ? { ...pending.ticks } : {};
}

/**
 * Saves `snapshot` and the ticks still to send, then redraws every Neem widget on the home screen
 * (and lock screen). The widgets' background task draws from the same files later on.
 */
export async function publishWidgets(snapshot: WidgetSnapshot, ticks: Record<string, boolean>) {
  writeSnapshotFile(snapshot);
  writePendingFile(snapshot.userId && Object.keys(ticks).length > 0 ? { userId: snapshot.userId, ticks } : null);
  await Promise.all(
    Object.values(ANDROID_WIDGETS).map((widgetName) =>
      requestWidgetUpdate({ widgetName, renderWidget: (info) => renderNeemWidget(widgetName, info) }).catch((err: unknown) =>
        console.warn(`Updating the ${widgetName} widget failed:`, err),
      ),
    ),
  );
}
