/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { escapeHtml, reportHtml, type Env } from "./html.ts";
import { groupProducts, journeyEvents, periodRange, reportImages, selectReport, selectSimulationReport } from "./select.ts";
import type { ReportData, ReportRoutine, ReportScan, ReportSimulation } from "./types.ts";

const NOW = new Date(2026, 9, 20, 15, 0); // 20 Oct 2026, 15:00 local

const scan = (over: Partial<ReportScan> = {}): ReportScan => ({
  id: "scan-1",
  createdAt: new Date(2026, 9, 18, 10).toISOString(),
  productId: null,
  name: "Hydra Serum",
  brand: "Leaf",
  category: "serum",
  size: null,
  ingredients: [],
  actives: [],
  claims: [],
  verified: false,
  source: "photo",
  image: "https://ik/scan-1",
  routineId: null,
  ...over,
});

const routine = (over: Partial<ReportRoutine> = {}): ReportRoutine => ({
  id: "routine-1",
  productName: "Hydra Serum",
  productBrand: "Leaf",
  productCategory: "serum",
  image: null,
  morning: true,
  evening: false,
  frequency: "label",
  weekdays: [],
  label: { timesPerWeek: 7 },
  morningReminder: 480,
  eveningReminder: null,
  status: "active",
  startsOn: "2026-06-01",
  pausedOn: null,
  createdAt: new Date(2026, 5, 1, 9).toISOString(),
  updatedAt: new Date(2026, 5, 1, 9).toISOString(),
  ...over,
});

const simulation = (over: Partial<ReportSimulation> = {}): ReportSimulation => ({
  id: "sim-1",
  createdAt: new Date(2026, 9, 18, 11).toISOString(),
  savedAt: new Date(2026, 9, 18, 11, 5).toISOString(),
  scanId: "scan-1",
  product: { name: "Hydra Serum", brand: "Leaf", category: "serum", verified: false, image: "https://ik/product" },
  faceGender: "female",
  profile: [{ concern: "redness", severity: "mild", score: 30, areas: ["cheeks"] }],
  relevanceScore: 7,
  conservative: false,
  frames: [
    { day: 0, status: "completed", image: "https://ik/d0" },
    { day: 30, status: "locked", image: null },
    { day: 60, status: "locked", image: null },
    { day: 90, status: "completed", image: "https://ik/d90" },
  ],
  summaries: { day0: "Start", day90: "End" },
  locale: "en",
  ...over,
});

const data = (over: Partial<ReportData> = {}): ReportData => ({
  generatedAt: NOW.toISOString(),
  account: { firstName: "Sam", createdAt: new Date(2026, 0, 1).toISOString() },
  face: null,
  profile: null,
  profileConfirmations: [],
  scans: [],
  routines: [],
  completions: [],
  simulations: [],
  ...over,
});

describe("periodRange", () => {
  it("covers today and the days before it, from local midnight", () => {
    const range = periodRange(7, NOW);
    assert.equal(range.fromKey, "2026-10-14");
    assert.equal(range.toKey, "2026-10-20");
    assert.equal(range.from.getHours(), 0);
    assert.equal(range.from.getDate(), 14);
    assert.equal(range.to, NOW);
  });
});

describe("groupProducts", () => {
  it("groups scans of the same product and keeps the verified reading", () => {
    const scans = [
      scan({ id: "a", createdAt: "2026-10-01T10:00:00.000Z" }),
      scan({ id: "b", createdAt: "2026-10-10T10:00:00.000Z", name: "hydra  serum" }),
      scan({ id: "c", createdAt: "2026-10-05T10:00:00.000Z", productId: "p1", verified: true }),
      scan({ id: "d", createdAt: "2026-10-06T10:00:00.000Z", productId: "p1", verified: false }),
    ];
    const products = groupProducts(scans, [], [simulation({ scanId: "a" })]);
    assert.equal(products.length, 2);
    const named = products.find((p) => p.key.startsWith("named:"))!;
    assert.deepEqual(named.scannedAt, ["2026-10-10T10:00:00.000Z", "2026-10-01T10:00:00.000Z"]);
    assert.equal(named.simulations, 1);
    const catalog = products.find((p) => p.key === "catalog:p1")!;
    assert.equal(catalog.scan.id, "c");
  });

  it("links a product to its routine only when the server matched one", () => {
    const products = groupProducts([scan({ routineId: "routine-1" }), scan({ id: "x", name: "Other" })], [routine()], []);
    assert.equal(products.find((p) => p.scan.id === "scan-1")?.routine?.id, "routine-1");
    assert.equal(products.find((p) => p.scan.id === "x")?.routine, null);
  });
});

describe("journeyEvents", () => {
  it("lists recorded events oldest first, with routine edits and pauses", () => {
    const events = journeyEvents(
      data({
        profileConfirmations: ["2026-09-01T10:00:00.000Z"],
        scans: [scan()],
        simulations: [simulation()],
        routines: [routine({ updatedAt: new Date(2026, 8, 15).toISOString(), status: "paused", pausedOn: "2026-10-02" })],
      }),
    );
    assert.deepEqual(
      events.map((e) => e.kind),
      ["routineStarted", "profileConfirmed", "routineUpdated", "routinePaused", "productScanned", "simulationSaved"],
    );
  });

  it("doesn't count a routine's creation write as an update", () => {
    assert.equal(journeyEvents(data({ routines: [routine()] })).filter((e) => e.kind === "routineUpdated").length, 0);
  });
});

describe("selectReport", () => {
  const history = data({
    profile: { id: "p", description: "", concerns: [], createdAt: "2026-05-01T00:00:00.000Z", confirmedAt: "2026-05-01T00:00:00.000Z" },
    profileConfirmations: ["2026-05-01T00:00:00.000Z"],
    scans: [scan(), scan({ id: "old", name: "Old Cream", createdAt: "2026-04-01T10:00:00.000Z" })],
    simulations: [simulation(), simulation({ id: "old-sim", savedAt: "2026-04-02T10:00:00.000Z", scanId: "old" })],
    routines: [routine()],
    completions: [
      { routineId: "routine-1", date: "2026-10-19" },
      { routineId: "routine-1", date: "2026-10-20" },
      { routineId: "routine-1", date: "2026-08-01" },
    ],
  });

  it("keeps the whole history in the complete report", () => {
    const content = selectReport(history, "complete", 30, NOW);
    assert.equal(content.range, null);
    assert.equal(content.products.length, 2);
    assert.equal(content.simulations.length, 2);
    assert.equal(content.stats.stepsCheckedOff, 3);
    assert.equal(content.stats.since, "2026-04-01T10:00:00.000Z");
    assert.equal(content.quietPeriod, false);
  });

  it("keeps only the period's activity, with the routine as a snapshot", () => {
    const content = selectReport(history, "period", 7, NOW);
    assert.deepEqual(content.products.map((p) => p.scan.id), ["scan-1"]);
    assert.deepEqual(content.simulations.map((s) => s.id), ["sim-1"]);
    assert.equal(content.stats.stepsCheckedOff, 2);
    assert.equal(content.stats.daysWithSteps, 2);
    assert.equal(content.stats.routinesStarted, 0);
    assert.equal(content.routines.length, 1);
    assert.ok(content.events.every((e) => Date.parse(e.at) >= content.range!.from.getTime()));
  });

  it("marks a quiet period but still has content when a snapshot exists", () => {
    const quiet = selectReport(data({ routines: [routine()] }), "period", 7, NOW);
    assert.equal(quiet.quietPeriod, true);
    assert.equal(quiet.hasContent, true);
  });

  it("has nothing to export without any record", () => {
    assert.equal(selectReport(data(), "complete", 30, NOW).hasContent, false);
    assert.equal(selectReport(data(), "period", 30, NOW).hasContent, false);
  });

  it("downloads each image once", () => {
    const content = selectReport(data({ scans: [scan(), scan({ id: "b" })], simulations: [simulation(), simulation({ id: "s2" })] }), "complete", 30, NOW);
    assert.deepEqual(reportImages(content).sort(), ["https://ik/d0", "https://ik/d90", "https://ik/product", "https://ik/scan-1"]);
  });
});

describe("selectSimulationReport", () => {
  const records = data({
    face: { gender: "female", image: "https://ik/face", personalized: false },
    scans: [scan({ routineId: "routine-1" }), scan({ id: "other", name: "Other Cream" })],
    simulations: [simulation(), simulation({ id: "sim-2", scanId: "other" })],
    routines: [routine(), routine({ id: "routine-2", productName: "Other Cream" })],
  });

  it("keeps only the simulation, its product and that product's routine", () => {
    const content = selectSimulationReport(records, "sim-1", NOW)!;
    assert.equal(content.kind, "simulation");
    assert.deepEqual(content.simulations.map((s) => s.id), ["sim-1"]);
    assert.deepEqual(content.products.map((p) => p.scan.id), ["scan-1"]);
    assert.deepEqual(content.routines.map((r) => r.id), ["routine-1"]);
    assert.equal(content.events.length, 0);
  });

  it("downloads only that simulation's images (not the next simulations' face)", () => {
    const content = selectSimulationReport(records, "sim-1", NOW)!;
    assert.deepEqual(reportImages(content).sort(), ["https://ik/d0", "https://ik/d90", "https://ik/product", "https://ik/scan-1"]);
  });

  it("is null for a simulation that isn't in the records", () => {
    assert.equal(selectSimulationReport(records, "gone", NOW), null);
  });
});

describe("reportHtml", () => {
  const env: Env = {
    t: (key, options) => (options ? `${key} ${JSON.stringify(options)}` : key),
    dir: "rtl",
    lang: "ar",
    date: (v) => new Date(v).toISOString().slice(0, 10),
    day: (k) => k,
    time: (m) => `${m}`,
    image: (url) => (url === "https://ik/d0" ? "data:image/webp;base64,AAAA" : undefined),
    fontFace: "",
    pageMargin: null,
    page: { width: 595, height: 842, zoom: 1 },
  };

  it("escapes the user's own text", () => {
    assert.equal(escapeHtml(`<b>"x"</b> & 'y'`), "&lt;b&gt;&quot;x&quot;&lt;/b&gt; &amp; &#39;y&#39;");
    const html = reportHtml(
      selectReport(
        data({
          profile: { id: "p", description: "<script>alert(1)</script>", concerns: [], createdAt: NOW.toISOString(), confirmedAt: null },
          scans: [scan({ name: "<img src=x onerror=alert(1)>" })],
        }),
        "complete",
        30,
        NOW,
      ),
      env,
    );
    assert.ok(!html.includes("<script>alert"));
    assert.ok(!html.includes("<img src=x"));
    assert.ok(html.includes('dir="rtl"'));
  });

  it("embeds downloaded images and shows placeholders for the rest and for locked days", () => {
    const html = reportHtml(selectReport(data({ simulations: [simulation()] }), "complete", 30, NOW), env);
    assert.ok(html.includes("data:image/webp;base64,AAAA"));
    assert.ok(!html.includes("https://ik/"));
    assert.ok(html.includes("skincareReport.pdf.dayLocked"));
    assert.ok(html.includes("skincareReport.pdf.simulationsNote"));
    assert.ok(html.includes("skincareReport.pdf.disclaimer"));
  });

  it("lays out a simulation's report with its own cover, the simulation and its product only", () => {
    const html = reportHtml(selectSimulationReport(data({ scans: [scan()], simulations: [simulation()] }), "sim-1", NOW)!, env);
    assert.ok(html.includes("skincareReport.pdf.titleSimulation"));
    assert.ok(html.includes("skincareReport.pdf.theProduct"));
    assert.ok(html.includes("skincareReport.pdf.disclaimer"));
    assert.ok(!html.includes("skincareReport.pdf.atAGlance"));
    assert.ok(!html.includes("skincareReport.pdf.journey"));
  });
});
