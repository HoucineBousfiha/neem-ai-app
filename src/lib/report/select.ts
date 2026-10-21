// What goes into a Skincare Report, worked out from the user's records (GET /api/report). Pure and
// shared-safe (no app imports), so Node's test runner loads it directly. Only facts: a scan is a
// scan (not a purchase), a reminder is a reminder (not a completed step).
import { addDays, type DateKey, toDateKey } from "../routine-schedule.ts";
import type { ReportData, ReportRoutine, ReportScan, ReportSimulation } from "./types.ts";

/** "simulation": one saved simulation, its product and that product's routine (from History). */
export type ReportKind = "complete" | "period" | "simulation";
export const PERIOD_DAYS = [7, 30, 90] as const;
export type PeriodDays = (typeof PERIOD_DAYS)[number];
export const DEFAULT_PERIOD: PeriodDays = 30;

/**
 * "Last N days": today and the N − 1 local calendar days before it, from local midnight on the
 * first day to now. Routine steps (stored as local days) count when their day is in the range.
 */
export type ReportRange = { from: Date; to: Date; fromKey: DateKey; toKey: DateKey; days: PeriodDays };

export function periodRange(days: PeriodDays, now: Date): ReportRange {
  const toKey = toDateKey(now);
  const fromKey = addDays(toKey, -(days - 1));
  const [y, m, d] = fromKey.split("-").map(Number);
  return { from: new Date(y, m - 1, d), to: now, fromKey, toKey, days };
}

/** One product in the inventory: every readable scan of it, with the facts of its best scan. */
export type ReportProduct = {
  key: string;
  /** The scan its facts come from: the newest verified one, else the newest. */
  scan: ReportScan;
  /** When it was scanned (newest first); in a periodic report, only the scans in the period. */
  scannedAt: string[];
  routine: ReportRoutine | null;
  /** Saved simulations made with one of these scans. */
  simulations: number;
};

export type JourneyEvent =
  | { kind: "profileConfirmed"; at: string }
  | { kind: "productScanned"; at: string; product: string | null }
  | { kind: "simulationSaved"; at: string; product: string | null }
  | { kind: "routineStarted"; at: string; product: string }
  | { kind: "routineUpdated"; at: string; product: string }
  | { kind: "routinePaused"; at: string; product: string };

export type ReportStats = {
  productsScanned: number;
  scans: number;
  simulationsSaved: number;
  routinesActive: number;
  routinesPaused: number;
  routinesStarted: number;
  stepsCheckedOff: number;
  /** Days with at least one step checked off. */
  daysWithSteps: number;
  /** The earliest record in the report (the journey's start), for the complete report. */
  since: string | null;
};

export type ReportContent = {
  kind: ReportKind;
  range: ReportRange | null;
  generatedAt: Date;
  data: ReportData;
  products: ReportProduct[];
  /** The current routine (a snapshot, whatever the period): active first, then by setup date. */
  routines: ReportRoutine[];
  simulations: ReportSimulation[];
  /** Oldest first. */
  events: JourneyEvent[];
  stats: ReportStats;
  /** The period has no recorded activity (the snapshot may still be worth a report). */
  quietPeriod: boolean;
  /** Anything at all to put in a document. */
  hasContent: boolean;
};

const productLabel = (p: { name: string | null; brand: string | null }) => p.name ?? p.brand;

/** Scans of the same product: the same catalog product, else the same brand and name. */
export function productKey(scan: Pick<ReportScan, "productId" | "brand" | "name" | "id">) {
  if (scan.productId) return `catalog:${scan.productId}`;
  const named = [scan.brand, scan.name].filter(Boolean).join(" ").trim().replace(/\s+/g, " ").toLowerCase();
  return named ? `named:${named}` : `scan:${scan.id}`;
}

/** Groups scans into products, newest scan first, keeping the most reliable reading's facts. */
export function groupProducts(scans: ReportScan[], routines: ReportRoutine[], simulations: ReportSimulation[]): ReportProduct[] {
  const byKey = new Map<string, ReportScan[]>();
  const sorted = [...scans].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const scan of sorted) {
    const key = productKey(scan);
    byKey.set(key, [...(byKey.get(key) ?? []), scan]);
  }
  return [...byKey.entries()].map(([key, group]) => {
    const ids = new Set(group.map((s) => s.id));
    const routineId = group.find((s) => s.routineId)?.routineId ?? null;
    return {
      key,
      scan: group.find((s) => s.verified) ?? group[0],
      scannedAt: group.map((s) => s.createdAt),
      routine: routines.find((r) => r.id === routineId) ?? null,
      simulations: simulations.filter((sim) => sim.scanId !== null && ids.has(sim.scanId)).length,
    };
  });
}

/** Everything that happened, as recorded: profile confirmations, scans, saved simulations, routine changes. */
export function journeyEvents(data: ReportData): JourneyEvent[] {
  const events: JourneyEvent[] = [
    ...data.profileConfirmations.map((at): JourneyEvent => ({ kind: "profileConfirmed", at })),
    ...data.scans.map((s): JourneyEvent => ({ kind: "productScanned", at: s.createdAt, product: productLabel(s) })),
    ...data.simulations.map((s): JourneyEvent => ({ kind: "simulationSaved", at: s.savedAt, product: productLabel(s.product) })),
  ];
  for (const r of data.routines) {
    events.push({ kind: "routineStarted", at: r.createdAt, product: r.productName });
    // Only the latest change of a routine is stored; earlier versions aren't kept.
    if (Date.parse(r.updatedAt) - Date.parse(r.createdAt) > 60_000) {
      events.push({ kind: "routineUpdated", at: r.updatedAt, product: r.productName });
    }
    // The pause starts on a local day: shown on that day (noon, so no time zone moves it).
    if (r.status === "paused" && r.pausedOn) {
      const [y, m, d] = r.pausedOn.split("-").map(Number);
      events.push({ kind: "routinePaused", at: new Date(y, m - 1, d, 12).toISOString(), product: r.productName });
    }
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

const inRange = (iso: string, range: ReportRange | null) => {
  if (!range) return true;
  const t = Date.parse(iso);
  return t >= range.from.getTime() && t <= range.to.getTime();
};

export function selectReport(data: ReportData, kind: ReportKind, days: PeriodDays, now: Date): ReportContent {
  const range = kind === "period" ? periodRange(days, now) : null;
  const scans = data.scans.filter((s) => inRange(s.createdAt, range));
  const simulations = data.simulations.filter((s) => inRange(s.savedAt, range));
  const events = journeyEvents(data).filter((e) => inRange(e.at, range));
  const completions = range ? data.completions.filter((c) => c.date >= range.fromKey && c.date <= range.toKey) : data.completions;
  const routines = [...data.routines].sort((a, b) => (a.status === b.status ? a.createdAt.localeCompare(b.createdAt) : a.status === "active" ? -1 : 1));
  const products = groupProducts(scans, data.routines, data.simulations);

  const stats: ReportStats = {
    productsScanned: products.length,
    scans: scans.length,
    simulationsSaved: simulations.length,
    routinesActive: data.routines.filter((r) => r.status === "active").length,
    routinesPaused: data.routines.filter((r) => r.status === "paused").length,
    routinesStarted: data.routines.filter((r) => inRange(r.createdAt, range)).length,
    stepsCheckedOff: completions.length,
    daysWithSteps: new Set(completions.map((c) => c.date)).size,
    since: range ? null : (journeyEvents(data)[0]?.at ?? null),
  };

  const quietPeriod = range !== null && events.length === 0 && completions.length === 0;
  const snapshot = data.profile !== null || data.routines.length > 0;
  const hasContent = range ? !quietPeriod || snapshot : snapshot || data.scans.length > 0 || data.simulations.length > 0;

  return { kind, range, generatedAt: now, data, products, routines, simulations, events, stats, quietPeriod, hasContent };
}

/**
 * The report for one saved simulation: the simulation, the product it was made with (all its readable
 * scans) and that product's routine, when it has one. Null when the simulation isn't in the records.
 */
export function selectSimulationReport(data: ReportData, simulationId: string, now: Date): ReportContent | null {
  const simulation = data.simulations.find((s) => s.id === simulationId);
  if (!simulation) return null;
  const scan = simulation.scanId ? data.scans.find((s) => s.id === simulation.scanId) : undefined;
  const scans = scan ? data.scans.filter((s) => productKey(s) === productKey(scan)) : [];
  const products = groupProducts(scans, data.routines, data.simulations);
  const routineId = products[0]?.routine?.id;
  const routines = data.routines.filter((r) => r.id === routineId);
  const stats: ReportStats = {
    productsScanned: products.length,
    scans: scans.length,
    simulationsSaved: 1,
    routinesActive: routines.filter((r) => r.status === "active").length,
    routinesPaused: routines.filter((r) => r.status === "paused").length,
    routinesStarted: routines.length,
    stepsCheckedOff: 0,
    daysWithSteps: 0,
    since: null,
  };
  return { kind: "simulation", range: null, generatedAt: now, data, products, routines, simulations: [simulation], events: [], stats, quietPeriod: false, hasContent: true };
}

/** Every image the document shows, once each, so it can be downloaded once. */
export function reportImages(content: ReportContent): string[] {
  const urls = [
    // A simulation's report shows its own Day 0, not the face picked for the next simulations.
    content.kind === "simulation" ? null : content.data.face?.image,
    ...content.products.map((p) => p.scan.image),
    ...content.routines.map((r) => r.image),
    ...content.simulations.flatMap((s) => [s.product.image, ...s.frames.map((f) => f.image)]),
  ];
  return [...new Set(urls.filter((u): u is string => !!u))];
}
