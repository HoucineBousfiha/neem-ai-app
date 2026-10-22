import { requestWidgetUpdate, type WidgetTaskHandler } from "react-native-android-widget";

import { readPendingFile, readSnapshotFile, writePendingFile } from "@/lib/widgets/files";
import { requestWidgetRefresh } from "@/lib/widgets/refresh";

import { ANDROID_WIDGETS, renderNeemWidget, TOGGLE_STEP } from "./widgets";

/**
 * Android runs this in the background (headless JS) when a widget is added, resized, due for its
 * periodic update or tapped. It draws from the snapshot the app last wrote and never calls the
 * server: the session lives in the app. Links (OPEN_URI) are opened by the system without coming
 * here; only a step's tick does.
 */
export const widgetTaskHandler: WidgetTaskHandler = async ({ widgetInfo, widgetAction, clickAction, clickActionData, renderWidget }) => {
  if (widgetAction === "WIDGET_DELETED") return;

  if (widgetAction === "WIDGET_CLICK" && clickAction === TOGGLE_STEP) {
    const key = typeof clickActionData?.key === "string" ? clickActionData.key : null;
    const snapshot = readSnapshotFile();
    // Ticks belong to the signed-in account; a tap on a signed-out widget changes nothing.
    if (key && snapshot?.userId) {
      const pending = readPendingFile();
      const ticks = pending?.userId === snapshot.userId ? pending.ticks : {};
      // The opposite of what the tapped row showed: a second tap before it redraws repeats the same choice.
      writePendingFile({ userId: snapshot.userId, ticks: { ...ticks, [key]: clickActionData?.done !== true } });
      // When Neem is running, it sends the tick now; otherwise the next time it opens.
      requestWidgetRefresh();
    }
    // Every Daily Routine widget shows the tick, not just the one tapped.
    await requestWidgetUpdate({ widgetName: ANDROID_WIDGETS.routine, renderWidget: (info) => renderNeemWidget(ANDROID_WIDGETS.routine, info) });
    return;
  }

  renderWidget(renderNeemWidget(widgetInfo.widgetName, widgetInfo));
};
