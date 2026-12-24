// Shared by the app and the server: what GET /api/report returns. Facts only, read from the user's
// own records; nothing here is generated for the report.
import type { DateKey, LabelDirections, RoutineStatus } from "../routine-schedule.ts";
import type { ProfileConcern } from "../skin-profile.ts";

/** An image the report may show: a signed (or public face) URL, sized for print, always WebP. */
export type ReportImage = string | null;

export type ReportConcern = Pick<ProfileConcern, "concern" | "severity" | "score" | "areas">;

export type ReportProfile = {
  id: string;
  description: string;
  concerns: ReportConcern[];
  createdAt: string;
  confirmedAt: string | null;
};

/** One product scan the analysis could read (identified or partial), with what was read from it. */
export type ReportScan = {
  id: string;
  createdAt: string;
  /** The catalog product, when the scan was verified: scans of the same product share it. */
  productId: string | null;
  name: string | null;
  brand: string | null;
  category: string | null;
  size: string | null;
  /** As printed on the label (INCI), in label order; empty when not legible. */
  ingredients: string[];
  actives: { name: string; strength: string | null }[];
  /** The label's claims, in the language the scan was read in. */
  claims: string[];
  verified: boolean;
  /** "manual": the user typed the name; nothing was read from a label. */
  source: "photo" | "manual" | "catalog";
  image: ReportImage;
  /** The routine this product is in, when it is in one. */
  routineId: string | null;
};

export type ReportRoutine = {
  id: string;
  productName: string;
  productBrand: string | null;
  productCategory: string | null;
  image: ReportImage;
  morning: boolean;
  evening: boolean;
  frequency: "label" | "daily" | "custom";
  weekdays: number[];
  /** The plan "Product recommendation" follows (null when there is none). */
  label: LabelDirections | null;
  morningReminder: number | null;
  eveningReminder: number | null;
  status: RoutineStatus;
  startsOn: DateKey;
  pausedOn: DateKey | null;
  createdAt: string;
  updatedAt: string;
};

export type ReportSimulation = {
  id: string;
  createdAt: string;
  savedAt: string;
  /** The product scan it was made from (null if that scan is no longer readable). */
  scanId: string | null;
  product: { name: string | null; brand: string | null; category: string | null; verified: boolean; image: ReportImage };
  faceGender: "female" | "male";
  /** The skin profile as it was when the simulation was made (profiles are frozen once used). */
  profile: ReportConcern[];
  relevanceScore: number | null;
  conservative: boolean;
  /** Day 0 (the user's starting face), then 30, 60 and 90. Locked days were never generated. */
  frames: { day: 0 | 30 | 60 | 90; status: "completed" | "locked" | "missing"; image: ReportImage }[];
  /** One line per day, in the language the simulation was made in. */
  summaries: Partial<Record<"day0" | "day30" | "day60" | "day90", string>> | null;
  locale: string;
};

export type ReportData = {
  generatedAt: string;
  account: { firstName: string | null; createdAt: string };
  /** The face model picked for the next simulations: its photo, or the user's version of it. */
  face: { gender: "female" | "male"; image: ReportImage; personalized: boolean } | null;
  /** The latest confirmed skin profile (or the latest one, when none was confirmed yet). */
  profile: ReportProfile | null;
  /** When each confirmed skin profile was confirmed, for the journey timeline. */
  profileConfirmations: string[];
  scans: ReportScan[];
  routines: ReportRoutine[];
  /** Routine steps the user checked off (date is the user's local day). */
  completions: { routineId: string; date: DateKey }[];
  simulations: ReportSimulation[];
};
