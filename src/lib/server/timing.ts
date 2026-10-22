// Server-only: stage timings of the AI pipeline (description reading, reference download, image
// edit, storage, check), so the slow stage is measured rather than guessed. Each run logs one line
// locally and one structured Sentry log with a number per stage. Never pass user text or URLs here:
// only ids, model settings and durations.
import { serverLog } from "./sentry.ts";

type Attributes = Record<string, string | number | boolean | null | undefined>;

export type Stopwatch = {
  /** Runs one stage and records how long it took (also when it throws). */
  stage<T>(name: string, run: () => Promise<T>): Promise<T>;
  /** Logs every stage and the total since the stopwatch started. */
  done(attributes?: Attributes): void;
};

export function stopwatch(task: string, attributes: Attributes = {}): Stopwatch {
  const started = performance.now();
  const stages: Record<string, number> = {};
  return {
    async stage(name, run) {
      const t = performance.now();
      try {
        return await run();
      } finally {
        stages[`${name}Ms`] = Math.round(performance.now() - t);
      }
    },
    done(extra = {}) {
      const all = { task, ...attributes, ...extra, ...stages, totalMs: Math.round(performance.now() - started) };
      const line = Object.entries(all)
        .filter(([, v]) => v !== null && v !== undefined)
        .map(([k, v]) => `${k}=${v}`)
        .join(" ");
      console.info(`[timing] ${line}`);
      serverLog("info", `AI timing ${task}`, { area: "ai_timing", ...all });
    },
  };
}
