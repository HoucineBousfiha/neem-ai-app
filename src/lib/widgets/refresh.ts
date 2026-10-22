// Asks the running app to sync the widgets (useWidgetSync listens). Safe to call from anywhere,
// including Android's widget background task: when the app isn't running, nothing listens and the
// next launch syncs instead.

let listener: (() => void) | null = null;

/** The widgets should show something new: a tick, a routine change, a new simulation. */
export function requestWidgetRefresh() {
  listener?.();
}

export function onWidgetRefreshRequest(handler: () => void) {
  listener = handler;
  return () => {
    if (listener === handler) listener = null;
  };
}
