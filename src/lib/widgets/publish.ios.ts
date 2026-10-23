import QuickActionsWidget from "@/widgets/ios/quick-actions-widget";
import { quickActionsProps, routineProps, simulationsProps } from "@/widgets/ios/props";
import RoutineWidget from "@/widgets/ios/routine-widget";
import SimulationsWidget from "@/widgets/ios/simulations-widget";

import { writeSnapshotFile } from "./files";
import { routineTimeline, type WidgetSnapshot, withoutNulls } from "./model";
import { widgetLanguage } from "./strings";

/**
 * Ticks made on the Daily Routine widget that the server doesn't have yet. expo-widgets keeps them
 * in the widget's timeline (in the App Group), where its tick buttons write them; only the given
 * account's are returned.
 */
export async function readWidgetTicks(userId: string): Promise<Record<string, boolean>> {
  try {
    const ticks: Record<string, boolean> = {};
    for (const entry of await RoutineWidget.getTimeline()) {
      if (entry.props.userId === userId) Object.assign(ticks, entry.props.toggled);
    }
    return ticks;
  } catch (err) {
    console.warn("Reading the widget's ticks failed:", err);
    return {};
  }
}

/**
 * Shows `snapshot` on the three widgets. The Daily Routine widget gets a timeline laid out ahead
 * (the evening switch, the next day), since WidgetKit decides when it may refresh; the others a
 * single entry. WidgetKit then redraws them within its own budget, usually at once while the app
 * is in the foreground.
 */
export async function publishWidgets(snapshot: WidgetSnapshot, ticks: Record<string, boolean>) {
  const language = widgetLanguage();
  const times = snapshot.userId ? routineTimeline(snapshot, new Date()) : [new Date()];
  // Without nulls, which the App Group can't store (see withoutNulls).
  RoutineWidget.updateTimeline(times.map((date) => ({ date, props: withoutNulls(routineProps(snapshot, date, ticks, language)) })));
  QuickActionsWidget.updateSnapshot(withoutNulls(quickActionsProps(snapshot, language)));
  SimulationsWidget.updateSnapshot(withoutNulls(simulationsProps(snapshot, language)));
  // Kept for the next sync: the simulations stay on the widget if they can't be read then.
  writeSnapshotFile(snapshot);
}
