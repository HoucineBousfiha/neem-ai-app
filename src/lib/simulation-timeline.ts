// The four frames of a simulation, in order. The viewer's progress runs from 0 (Day 0) to
// DAYS.length - 1 (Day 90); whole numbers are the frames, fractions are crossfades between them.
export const DAYS = [0, 30, 60, 90] as const;
export type Day = (typeof DAYS)[number];

export const LAST_FRAME = DAYS.length - 1;

/** Summary key for each day (static until the simulation pipeline writes real summaries). */
export const DAY_SUMMARY = {
  0: "simulation.summary.day0",
  30: "simulation.summary.day30",
  60: "simulation.summary.day60",
  90: "simulation.summary.day90",
} as const satisfies Record<Day, string>;
