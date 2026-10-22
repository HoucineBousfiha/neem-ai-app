import { useAuth } from "@clerk/expo";
import { randomUUID } from "expo-crypto";
import { addUserInteractionListener } from "expo-widgets";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Platform } from "react-native";

import { ApiError, useApi } from "@/lib/api";
import { clearTaskReminders } from "@/lib/notifications/reminders";
import { addDays, completionKey, isDateKey, isUuid, toDateKey } from "@/lib/routine-schedule";
import { routineImagePath, routinesPath } from "@/lib/routines";
import type { RoutinesResponse } from "@/lib/server/routines";
import { listSimulations } from "@/lib/simulation-client";

import { clearWidgetFiles, pruneWidgetImages, readSnapshotFile, widgetImage } from "./files";
import { signedOutSnapshot, snapshotDays, WIDGET_SIMULATIONS, type WidgetLogo, type WidgetSimulation, type WidgetSnapshot } from "./model";
import { publishWidgets, readWidgetTicks } from "./publish";
import { onWidgetRefreshRequest } from "./refresh";

type Api = ReturnType<typeof useApi>;

// Widget thumbnails: about 3× the largest place they're drawn (a 46pt face, a 38pt product photo),
// small enough for WidgetKit's tight memory budget.
const THUMB_PX = 192;
const endpoint = process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT;
const TRANSFORM = `w-${THUMB_PX},c-at_max,q-80,f-png`;
/** A public ImageKit image (catalog product, face model) as a widget thumbnail. */
const publicThumb = (path: string) => `${endpoint}/${path.replace(/^\//, "")}?tr=${TRANSFORM}`;
/** A signed URL's stable part: the same image keeps the same file, though its link changes daily. */
const stable = (url: string) => url.split("?")[0];

// A foreground return within this long of the last sync doesn't sync again.
const FOREGROUND_MIN_MS = 60_000;
// Changes in the app (a tick, a routine edit) often come in bursts: one sync after them.
const REFRESH_DEBOUNCE_MS = 1_500;

// The Neem symbol (assets/Neem-Logo-Assets/…/04_Symbol, color versions): forest on the cream
// canvas, cream on the dark one.
const LOGO = { light: "neem/brand/neem-symbol-light-v1.png", dark: "neem/brand/neem-symbol-dark-v1.png" };

/** The Neem symbol as widget files (downloaded once, then kept). */
async function readLogo(): Promise<WidgetLogo> {
  const [light, dark] = await Promise.all(
    [LOGO.light, LOGO.dark].map((path) => widgetImage(`${path}#${TRANSFORM}`, publicThumb(path))),
  );
  return { light, dark };
}

/**
 * Sends the ticks made on the widget, through the same route as Home's ticks. A tick the server
 * refuses (not due, routine gone) is dropped, so the widget shows what the server has; one that
 * couldn't be sent (offline) is kept for the next sync. Returns the keys that are settled.
 */
async function sendWidgetTicks(api: Api, ticks: Record<string, boolean>) {
  const settled = new Map<string, boolean>();
  for (const [key, completed] of Object.entries(ticks)) {
    const [routineId, date, slot] = key.split("|");
    if (!isUuid(routineId) || !isDateKey(date) || (slot !== "morning" && slot !== "evening")) {
      settled.set(key, completed);
      continue;
    }
    try {
      await api(`/api/routines/${routineId}/tasks`, { method: "PUT", json: { requestId: randomUUID(), date, slot, completed } });
      settled.set(key, completed);
      // Done: its reminder leaves the notification list, as when ticked on Home.
      if (completed) void clearTaskReminders({ routineId, date, slot });
    } catch (err) {
      if (err instanceof ApiError && err.status < 500 && err.status !== 401) settled.set(key, completed);
      else console.warn("Sending a widget tick failed:", err);
    }
  }
  return settled;
}

/** The latest saved simulations with their Day 0 and Day 90 as widget files; null when they can't be read. */
async function readSimulations(api: Api): Promise<WidgetSimulation[] | null> {
  let simulations;
  try {
    simulations = await listSimulations(api, "saved", { full: THUMB_PX, thumb: THUMB_PX });
  } catch (err) {
    console.warn("Reading simulations for the widgets failed:", err);
    return null;
  }
  const frame = async (simulation: (typeof simulations)[number], day: 0 | 90) => {
    const f = simulation.frames.find((candidate) => candidate.day === day);
    if (!f || f.status !== "completed") return null;
    if (f.imagePath) return widgetImage(`${f.imagePath}#${TRANSFORM}`, publicThumb(f.imagePath));
    return f.thumbUrl ? widgetImage(stable(f.thumbUrl), f.thumbUrl) : null;
  };
  const latest = simulations
    .filter((simulation) => simulation.savedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, WIDGET_SIMULATIONS);
  return Promise.all(
    latest.map(async (simulation) => ({
      id: simulation.id,
      productName: simulation.product.name,
      productBrand: simulation.product.brand,
      createdAt: simulation.createdAt,
      before: await frame(simulation, 0),
      after: await frame(simulation, 90),
    })),
  );
}

/**
 * Reads the account's routines and simulations and shows them on the widgets. `current` turns false
 * once the account signs out: a sync still running then never shows its records.
 */
async function syncWidgets(api: Api, userId: string, current: () => boolean) {
  const sent = await sendWidgetTicks(api, await readWidgetTicks(userId));

  const today = toDateKey(new Date());
  const range = { from: today, to: addDays(today, 1) };
  const [routinesResponse, simulations, logo] = await Promise.all([
    api(`${routinesPath(range)}&pw=${THUMB_PX}`, { headers: { "Cache-Control": "no-cache" } }).then(
      (response) => response.json() as Promise<RoutinesResponse>,
    ),
    readSimulations(api),
    readLogo(),
  ]);
  const { routines, completions } = routinesResponse;

  // Photos for the products due on the days shown: the catalog image, else the user's own photo.
  const due = new Set(snapshotDays(routines, today, new Map()).flatMap((day) => day.steps.map((step) => step.routineId)));
  const images = new Map<string, string>();
  await Promise.all(
    routines
      .filter((routine) => due.has(routine.id))
      .map(async (routine) => {
        const path = routineImagePath(routine);
        const uri = path
          ? await widgetImage(`${path}#${TRANSFORM}`, publicThumb(path))
          : routine.productPhotoUrl
            ? await widgetImage(stable(routine.productPhotoUrl), routine.productPhotoUrl)
            : null;
        if (uri) images.set(routine.id, uri);
      }),
  );

  // The simulations couldn't be read (offline): keep the ones the widget shows, if they're this account's.
  const previous = readSnapshotFile();
  const snapshot: WidgetSnapshot = {
    version: 1,
    userId,
    updatedAt: Date.now(),
    hasRoutines: routines.length > 0,
    days: snapshotDays(routines, today, images),
    completed: completions.map((c) => completionKey(c.routineId, c.date, c.slot)),
    simulations: simulations ?? (previous?.userId === userId ? previous.simulations : []),
    logo,
  };

  // Ticks made on the widget while this ran are still to send; the ones just sent are now in `completed`.
  const pending = await readWidgetTicks(userId);
  const unsent = Object.fromEntries(Object.entries(pending).filter(([key, value]) => sent.get(key) !== value));
  if (!current()) return;
  await publishWidgets(snapshot, unsent);
  pruneWidgetImages([
    ...snapshot.days.flatMap((day) => day.steps.map((step) => step.image)),
    ...snapshot.simulations.flatMap((simulation) => [simulation.before, simulation.after]),
    logo.light,
    logo.dark,
  ]);
}

/** Signed out: the widgets keep nothing of the account (photos, routine, unsent ticks), only the Neem symbol. */
async function clearWidgets(current: () => boolean) {
  clearWidgetFiles();
  await publishWidgets(signedOutSnapshot(), {});
  // Offline, the widgets keep the SF Symbol / line-icon fallback until the next sync.
  const logo = await readLogo();
  if ((logo.light || logo.dark) && current()) await publishWidgets(signedOutSnapshot(logo), {});
}

/**
 * Keeps the home screen and lock screen widgets in step with the account: whenever the app opens or
 * comes back to the foreground (at most once a minute), after changes in the app
 * (requestWidgetRefresh), when the language changes, and right away when a widget tick arrives while
 * the app is running. The OS decides when widgets actually redraw, so this never promises real
 * time. `enabled`: signed in with the account ready. Signing out clears the widgets.
 */
export function useWidgetSync(enabled: boolean) {
  const api = useApi();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { i18n } = useTranslation();
  const state = useRef<{ running: boolean; next: (() => Promise<void>) | null; lastAt: number }>({ running: false, next: null, lastAt: 0 });

  useEffect(() => {
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;
    if (!isLoaded || isSignedIn) return;
    let active = true;
    state.current.lastAt = 0;
    void clearWidgets(() => active).catch((err: unknown) => console.warn("Clearing the widgets failed:", err));
    return () => {
      active = false;
    };
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    if (!enabled || !userId || (Platform.OS !== "ios" && Platform.OS !== "android")) return;
    const current = state.current;
    let active = true;

    // One sync at a time; a request during one runs once it's over (the latest request, so a
    // language change or a new account is what runs).
    const run = async () => {
      if (current.running) {
        current.next = run;
        return;
      }
      current.running = true;
      try {
        if (active) {
          current.lastAt = Date.now();
          await syncWidgets(api, userId, () => active).catch((err: unknown) => console.warn("Syncing the widgets failed:", err));
        }
      } finally {
        current.running = false;
        const next = current.next;
        current.next = null;
        if (next) void next();
      }
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void run(), REFRESH_DEBOUNCE_MS);
    };

    void run();
    const appState = AppState.addEventListener("change", (next) => {
      if (next === "active" && Date.now() - current.lastAt > FOREGROUND_MIN_MS) void run();
    });
    const requests = onWidgetRefreshRequest(soon);
    // iOS: a tick on the widget while the app is alive (in the background, most often).
    const interactions = Platform.OS === "ios" ? addUserInteractionListener(soon) : null;
    return () => {
      active = false;
      clearTimeout(timer);
      appState.remove();
      requests();
      interactions?.remove();
    };
    // The language is listed so the widgets switch language with the app.
  }, [enabled, userId, api, i18n.language]);
}
