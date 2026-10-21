// Turns a Skincare Report into a PDF on the phone (expo-print) and hands it to the share sheet.
// Images are downloaded once each into a private cache folder, embedded, and deleted right after;
// the PDF stays in that folder only while the report screen is open.
import { PlayfairDisplay_600SemiBold } from "@expo-google-fonts/playfair-display";
import { requireOptionalNativeModule } from "expo";
import { Directory, File, Paths } from "expo-file-system";
import { getLocales } from "expo-localization";
import { Platform } from "react-native";

import { formatTime } from "@/components/schedule/format";
import i18n, { currentLanguage } from "@/i18n";
import { toDateKey } from "@/lib/routine-schedule";

import { reportHtml, SHEET_MARGIN } from "./html";
import { reportImages, type ReportContent } from "./select";

type PrintModule = typeof import("expo-print");
type SharingModule = typeof import("expo-sharing");
type AssetModule = typeof import("expo-asset");

/**
 * The native modules load only when a report is made: Expo Router loads every route at startup, so
 * importing them at the top would crash the whole app on a binary built without them. The native
 * module is looked up first, without throwing: requiring a package whose native module is missing
 * throws once, and Metro then hands back a broken copy of it on every later require.
 */
function load<T>(packageName: string, nativeName: string, get: () => T): T {
  const missing = () => new Error(`${packageName}'s native module (${nativeName}) isn't in this build; rebuild the app to make reports`);
  if (!requireOptionalNativeModule(nativeName)) throw missing();
  const module = get();
  if (!module) throw missing();
  return module;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nativePrint = () => load("expo-print", "ExpoPrint", () => require("expo-print") as PrintModule);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nativeSharing = () => load("expo-sharing", "ExpoSharing", () => require("expo-sharing") as SharingModule);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nativeAsset = () => load("expo-asset", "ExpoAsset", () => require("expo-asset") as AssetModule);

// Several at a time: quick on a good connection without flooding a slow one.
const DOWNLOADS_AT_ONCE = 6;

/** The app's private working folder for reports (inside the cache, never shared on its own). */
const workRoot = () => new Directory(Paths.cache, "skincare-report");
// A run's folder is named after when it started: the report sheet and an assistant card can each
// hold a PDF at the same time, and leftovers of runs the app couldn't clean up are swept later.
const STALE_MS = 60 * 60 * 1000;

const remove = (dir: Directory) => {
  try {
    if (dir.exists) dir.delete();
  } catch (err) {
    console.warn("Clearing report files failed:", err);
  }
};

/** Deletes runs older than an hour (a PDF from a screen that closed without cleaning up, an interrupted run). */
function sweepStaleRuns() {
  try {
    const root = workRoot();
    if (!root.exists) return;
    for (const entry of root.list()) {
      const started = Number(entry.name.split("-")[0]);
      if (entry instanceof Directory && (!Number.isFinite(started) || Date.now() - started > STALE_MS)) remove(entry);
    }
  } catch (err) {
    console.warn("Sweeping report files failed:", err);
  }
}

async function mapLimit<T, R>(items: T[], limit: number, run: (item: T, index: number) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await run(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Playfair Display for the headings, embedded so the PDF looks the same everywhere. */
async function fontFace() {
  try {
    const { Asset } = nativeAsset();
    const [asset] = await Asset.loadAsync(PlayfairDisplay_600SemiBold);
    if (!asset.localUri) return "";
    const base64 = await new File(asset.localUri).base64();
    return `@font-face { font-family: "Playfair Display"; font-weight: 600; src: url(data:font/ttf;base64,${base64}) format("truetype"); }`;
  } catch (err) {
    // The serif fallback still reads well.
    console.warn("Embedding the report font failed:", err);
    return "";
  }
}

// Arabic keeps Latin digits, as elsewhere in the app.
const dateLocale = () => (currentLanguage() === "ar" ? "ar-u-nu-latn" : currentLanguage());

// US and Canada print on Letter; everyone else on A4 (sizes in points).
function pageSize() {
  const region = getLocales()[0]?.regionCode;
  return region === "US" || region === "CA" ? { width: 612, height: 792 } : { width: 595, height: 842 };
}

export type Progress = { step: "photos" | "layout"; done: number; total: number };

export type GeneratedReport = { uri: string; pages: number; folder: string };

/** Deletes one report's files (its PDF): when it's replaced, or its screen or card goes away. */
export function deleteReport(report: GeneratedReport) {
  remove(new Directory(report.folder));
}

export async function generateReportPdf(content: ReportContent, onProgress: (progress: Progress) => void): Promise<GeneratedReport> {
  // First, so a binary without expo-print fails at once (the screen shows its error), before any download.
  const Print = nativePrint();
  sweepStaleRuns();
  const dir = new Directory(workRoot(), `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  dir.create({ intermediates: true, idempotent: true });

  // Photos: each downloaded once, read as base64, then deleted. One that fails shows a placeholder.
  const urls = reportImages(content);
  let done = 0;
  onProgress({ step: "photos", done, total: urls.length });
  const embedded = new Map<string, string>();
  const [font] = await Promise.all([
    fontFace(),
    mapLimit(urls, DOWNLOADS_AT_ONCE, async (url, i) => {
      const target = new File(dir, `image-${i}.webp`);
      try {
        const file = await File.downloadFileAsync(url, target, { idempotent: true });
        embedded.set(url, `data:image/webp;base64,${await file.base64()}`);
      } catch (err) {
        console.warn("A report image couldn't be downloaded:", err instanceof Error ? err.message : err);
      } finally {
        try {
          if (target.exists) target.delete();
        } catch {
          // Removed with the folder later.
        }
        onProgress({ step: "photos", done: ++done, total: urls.length });
      }
    }),
  ]);

  onProgress({ step: "layout", done: 0, total: 0 });
  const language = currentLanguage();
  const t = i18n.getFixedT(language) as unknown as (key: string, options?: Record<string, unknown>) => string;
  // WebKit prints at a fixed 1.25 shrink (iOS); the sheets are drawn that much larger to fill the page.
  const page = { ...pageSize(), zoom: Platform.OS === "ios" ? 1.25 : 1 };
  const html = reportHtml(content, {
    t,
    lang: language,
    dir: language === "ar" ? "rtl" : "ltr",
    date: (value) => new Date(value).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" }),
    day: (key) => new Date(`${key}T12:00:00`).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" }),
    time: formatTime,
    image: (url) => (url ? embedded.get(url) : undefined),
    fontFace: font,
    // iOS: each page is a sheet with its own margins (see html.ts), so the paper has none. Android's
    // print view runs no script and keeps the plain flow, with the margins from the page's CSS.
    pageMargin: Platform.OS === "ios" ? null : `${SHEET_MARGIN}px`,
    page,
  });

  try {
    const printed = await Print.printToFileAsync({ html, width: page.width, height: page.height });
    // A readable file name for the share sheet and Files; kept in the private folder.
    const name = content.kind === "simulation" ? "Neem-Simulation-Report" : "Neem-Skincare-Report";
    const pdf = new File(dir, `${name}-${toDateKey(content.generatedAt)}.pdf`);
    const source = new File(printed.uri);
    await source.move(pdf, { overwrite: true });
    return { uri: pdf.uri, pages: printed.numberOfPages, folder: dir.uri };
  } catch (err) {
    remove(dir);
    throw err;
  }
}

/** The native share sheet: save to Files, AirDrop, mail, print… (iOS shows the PDF's preview on top). */
export async function shareReport(uri: string, dialogTitle: string) {
  const Sharing = nativeSharing();
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle });
  return true;
}

/** The system's document preview (print preview, from which it can also be saved as a PDF). */
export async function previewReport(uri: string) {
  try {
    const Print = nativePrint();
    await Print.printAsync({ uri });
  } catch {
    // Closing the preview rejects on iOS: nothing went wrong.
  }
}
