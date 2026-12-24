// The app's in-app alerts: a short message at the top of the screen, over everything (modals
// included), after an important action: it worked (success), it didn't (error), take care
// (warning), or good to know (info). Drawn by AlertHost (src/components/alerts/alert-host.tsx),
// mounted once at the root. Questions that need an answer (delete? leave?) stay native dialogs.
//
//   alerts.success(t("market.listing.saved"));
//   alerts.error({ title: t("…failedTitle"), message: t("…failedBody"), action: { label: t("alerts.retry"), onPress: retry } });

export type AlertKind = "success" | "error" | "warning" | "info";

export type AlertAction = { label: string; onPress: () => void };

export type AlertOptions = {
  title: string;
  message?: string;
  /** One button on the alert (Retry, Undo, View, Settings…); pressing it also closes the alert. */
  action?: AlertAction;
  /** How long it stays, in ms. By default from its kind, longer with an action. */
  duration?: number;
  /** Showing the same id again replaces it instead of queueing a copy (e.g. one per failed save). */
  id?: string;
  /** No haptic of its own: for an alert that follows something already felt (an add to cart landing). */
  quiet?: boolean;
};

export type AlertItem = Required<Pick<AlertOptions, "title" | "id" | "duration">> &
  Pick<AlertOptions, "message" | "action" | "quiet"> & { kind: AlertKind; key: number };

// Errors and warnings stay long enough to read twice; an action adds time to reach it.
const DURATION: Record<AlertKind, number> = { success: 3200, info: 4200, warning: 5200, error: 6000 };
const ACTION_EXTRA = 2000;

let queue: AlertItem[] = [];
let nextKey = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const subscribeAlerts = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getAlerts = () => queue;

export function showAlert(kind: AlertKind, options: AlertOptions | string) {
  const { title, message, action, duration, id, quiet } = typeof options === "string" ? { title: options } : options;
  const key = nextKey++;
  const item: AlertItem = {
    kind,
    key,
    id: id ?? `alert-${key}`,
    title,
    message,
    action,
    quiet,
    duration: duration ?? DURATION[kind] + (action ? ACTION_EXTRA : 0),
  };
  const same = queue.findIndex((shown) => shown.id === item.id);
  // The same alert again: the one showing is refreshed in place, a queued one is replaced.
  queue = same === -1 ? [...queue, item] : queue.map((shown, index) => (index === same ? item : shown));
  emit();
  return item.id;
}

/** Closes an alert (by id), or the one showing. */
export function dismissAlert(id?: string) {
  const target = id ?? queue[0]?.id;
  if (!target) return;
  queue = queue.filter((shown) => shown.id !== target);
  emit();
}

export const alerts = {
  success: (options: AlertOptions | string) => showAlert("success", options),
  error: (options: AlertOptions | string) => showAlert("error", options),
  warning: (options: AlertOptions | string) => showAlert("warning", options),
  info: (options: AlertOptions | string) => showAlert("info", options),
  dismiss: dismissAlert,
};
