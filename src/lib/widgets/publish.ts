import type { WidgetSnapshot } from "./model";

// No widgets outside iOS and Android (see publish.ios.ts and publish.android.ts).

/** Ticks made on the widget that the server doesn't have yet, by completion key. */
export async function readWidgetTicks(_userId: string): Promise<Record<string, boolean>> {
  return {};
}

/** Shows `snapshot` on every widget, with the widget ticks still to be sent on top. */
export async function publishWidgets(_snapshot: WidgetSnapshot, _ticks: Record<string, boolean>): Promise<void> {}
