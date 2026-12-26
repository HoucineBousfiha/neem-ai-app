// Server-only: import from API routes and Inngest functions, never from app screens.
//
// The daily cost guard. Every OpenAI call adds its cost to the day's total (`ai_costs`), and while
// that total is over `dailyAiBudget` new simulations are paused (app-config.ts); runs already going
// finish, readings and the assistant go on. Reaching it is reported to Sentry once a day.
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { aiBudgetDays, aiCosts } from "@/db/schema";
import { aiDay, getAppConfig, refreshAppConfig } from "@/lib/server/app-config";
import { reportServerError } from "@/lib/server/sentry";

/** Adds one call to today's total. One query on the request's own connection. */
export async function recordAiCost({ task, model, costUsd }: { task: string; model: string; costUsd: number }) {
  const micros = Math.ceil(costUsd * 1e6);
  // The sum doesn't see the row being added in the same statement: `micros` is added to it.
  const { rows } = await db.execute<{ spent: number }>(sql`
    with added as (
      insert into ${aiCosts} (day, task, model, calls, cost_micros) values (${aiDay}, ${task}, ${model}, 1, ${micros})
      on conflict (day, task, model) do update set calls = ai_costs.calls + 1, cost_micros = ai_costs.cost_micros + excluded.cost_micros
    )
    select (coalesce(sum(cost_micros), 0) + ${micros}::bigint)::float8 / 1e6 as spent from ${aiCosts} where day = ${aiDay}`);
  const { spent } = rows[0];
  const { dailyAiBudget, overDailyBudget } = await getAppConfig();
  if (spent < dailyAiBudget) return;
  if (!overDailyBudget) refreshAppConfig();

  const first = await db.execute(sql`
    insert into ${aiBudgetDays} (day, budget_usd) values (${aiDay}, ${dailyAiBudget}) on conflict (day) do nothing returning day`);
  if (first.rows.length === 0) return;
  const message = `Daily AI budget reached ($${dailyAiBudget}): new simulations are paused until midnight in Morocco`;
  console.warn(message);
  await reportServerError(new Error(message), { area: "ai_budget", extra: { spentUsd: spent, budgetUsd: dailyAiBudget } });
}
