import type { WidgetColors } from "@/lib/widgets/colors";
import type { RoutineView } from "@/lib/widgets/model";
import type { Slot } from "@/lib/routine-schedule";

// What the app hands each iOS widget (expo-widgets props). Everything is worked out and translated
// in the app: widget code runs in an isolated runtime with no imports, i18n or app state.

type Palette = { light: WidgetColors; dark: WidgetColors };

/** The Neem symbol as App Group files for light and dark ("" until downloaded: an SF Symbol stands in). */
type Logo = { light: string; dark: string };

export type RoutineWidgetStep = {
  /** Completion key (routine|date|slot): also the tick button's target. */
  key: string;
  name: string;
  brand: string;
  /** Local file in the App Group, or "" for the placeholder. */
  image: string;
  /** Opens the product's routine. */
  url: string;
  markDone: string;
  markNotDone: string;
};

export type RoutineWidgetProps = {
  logo: Logo;
  /** The account the entry belongs to: another account's unsent ticks are never sent. */
  userId: string | null;
  state: RoutineView["state"];
  rtl: boolean;
  colors: Palette;
  slot: Slot;
  title: string;
  body: string;
  steps: RoutineWidgetStep[];
  /** Ticked steps: the server's ticks, with the widget's own on top. */
  done: Record<string, boolean>;
  /** Ticks made on the widget, kept until the app has sent them (see src/lib/widgets/sync.ts). */
  toggled: Record<string, boolean>;
  labels: { progress: string; allDone: string; assistant: string; scan: string; more: string };
  urls: { open: string; assistant: string; scan: string };
};

export type QuickActionsWidgetProps = {
  logo: Logo;
  rtl: boolean;
  colors: Palette;
  labels: { assistant: string; askNeem: string; scan: string; scanProduct: string };
  urls: { assistant: string; scan: string };
};

/** The Lock Screen variant's one action, chosen by long-pressing the widget (iOS 17+). */
export type QuickActionsConfiguration = { action?: "scan" | "assistant" };

export type SimulationsWidgetProps = {
  logo: Logo;
  state: "signedOut" | "empty" | "ready";
  rtl: boolean;
  colors: Palette;
  title: string;
  body: string;
  /** The latest saved simulation. */
  latest: { product: string; date: string; before: string; after: string; url: string } | null;
  /** The one before it, as a small history hint on the medium size. */
  earlier: { after: string; url: string } | null;
  labels: { ai: string; day0: string; day90: string; viewHistory: string; downloadReport: string; report: string; earlier: string };
  urls: { open: string; history: string; report: string };
};
