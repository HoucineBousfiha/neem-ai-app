import { Directory, File, Paths } from "expo-file-system";
import { widgetsDirectory } from "expo-widgets";
import { Platform } from "react-native";

import { isWidgetSnapshot, type WidgetSnapshot } from "./model";

// Where widget data lives on the device. iOS widgets run in their own process and can only read the
// App Group container the app shares with them (expo-widgets' `widgetsDirectory`); Android widgets
// are drawn by the app's own process, so its private documents folder is enough. Nothing here leaves
// the device, and signing out deletes it (see clearWidgetFiles).

function root(): Directory | null {
  if (Platform.OS === "ios") return widgetsDirectory ? new Directory(widgetsDirectory) : null;
  if (Platform.OS === "android") return new Directory(Paths.document, "widgets");
  return null;
}

function ensure(dir: Directory) {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const imagesDir = () => {
  const base = root();
  return base ? new Directory(base, "images") : null;
};

// ---- Snapshot and pending ticks (Android) ----------------------------------------------------------
// iOS keeps both in the widgets' own timeline (expo-widgets stores it in the App Group).

const jsonFile = (name: string) => {
  const base = root();
  return base ? new File(base, name) : null;
};

function readJson(name: string): unknown {
  try {
    const file = jsonFile(name);
    return file?.exists ? JSON.parse(file.textSync()) : null;
  } catch {
    return null;
  }
}

function writeJson(name: string, value: unknown) {
  const base = root();
  if (!base) return;
  ensure(base);
  const file = new File(base, name);
  if (!file.exists) file.create();
  file.write(JSON.stringify(value));
}

export function readSnapshotFile(): WidgetSnapshot | null {
  const value = readJson("snapshot.json");
  return isWidgetSnapshot(value) ? value : null;
}

export const writeSnapshotFile = (snapshot: WidgetSnapshot) => writeJson("snapshot.json", snapshot);

/** Ticks made on the widget that the server doesn't have yet, by completion key, for one account. */
export type PendingTicks = { userId: string; ticks: Record<string, boolean> };

export function readPendingFile(): PendingTicks | null {
  const value = readJson("pending.json") as PendingTicks | null;
  return value && typeof value.userId === "string" && typeof value.ticks === "object" && value.ticks !== null ? value : null;
}

export const writePendingFile = (pending: PendingTicks | null) => writeJson("pending.json", pending);

// ---- Images ---------------------------------------------------------------------------------------

/** A short stable name for an image source (its path, not the signed query, which changes daily). */
function nameFor(source: string) {
  let hash = 5381;
  for (let i = 0; i < source.length; i++) hash = ((hash << 5) + hash + source.charCodeAt(i)) | 0;
  return `img-${(hash >>> 0).toString(16)}`;
}

/**
 * A local copy of a remote image for the widgets, downloaded once per source: `key` names the image
 * (a stable path) and `url` is where to fetch it today. Null when it can't be fetched (offline, an
 * expired link): the widget then shows its placeholder rather than a broken image.
 */
export async function widgetImage(key: string, url: string): Promise<string | null> {
  const dir = imagesDir();
  if (!dir) return null;
  ensure(dir);
  const file = new File(dir, nameFor(key));
  if (file.exists && (file.size ?? 0) > 0) return file.uri;
  try {
    const downloaded = await File.downloadFileAsync(url, file, { idempotent: true });
    return downloaded.uri;
  } catch (err) {
    console.warn("Widget image download failed:", err);
    if (file.exists) file.delete();
    return null;
  }
}

/** Deletes the widget images no longer shown. */
export function pruneWidgetImages(keep: Iterable<string | null>) {
  const dir = imagesDir();
  if (!dir?.exists) return;
  // Compared by name: the same file can come back as file:/ or file:///.
  const kept = new Set([...keep].filter((uri): uri is string => !!uri).map((uri) => uri.split("/").pop()));
  for (const entry of dir.list()) {
    if (entry instanceof File && !kept.has(entry.name)) entry.delete();
  }
}

/** Signing out: no photo, routine or pending tick of the account stays on the device. */
export function clearWidgetFiles() {
  const dir = imagesDir();
  if (dir?.exists) dir.delete();
  for (const name of ["snapshot.json", "pending.json"]) {
    const file = jsonFile(name);
    if (file?.exists) file.delete();
  }
}
