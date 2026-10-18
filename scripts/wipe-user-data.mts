// One-off: removes every user's data from the database, keeping the app's reference data
// (face_models, and the inventories of face-model photos). Run from the project root:
//   node --env-file=.env scripts/wipe-user-data.mts
// Irreversible. Delete this file once it has run.
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL!);

const steps = [
  ["routine_completions", sql`delete from routine_completions`],
  ["reminder_deliveries", sql`delete from reminder_deliveries`],
  ["routines", sql`delete from routines`],
  ["push_devices", sql`delete from push_devices`],
  ["simulation_frames", sql`delete from simulation_frames`],
  ["simulations", sql`delete from simulations`],
  ["personalized_faces", sql`delete from personalized_faces`],
  ["product_scans", sql`delete from product_scans`],
  ["skin_profiles", sql`delete from skin_profiles`],
  ["entitlements", sql`delete from entitlements`],
  ["free_credit_claims", sql`delete from free_credit_claims`],
  ["users", sql`delete from users`],
  ["reference_inventories (user photos)", sql`delete from reference_inventories where image_path like 'neem/users/%'`],
  ["products (from test scans)", sql`delete from products`],
] as const;

// One transaction: either everything is removed, or nothing is.
const results = await sql.transaction(steps.map(([, query]) => query), { fullResults: true });
results.forEach((result, i) => console.log(steps[i][0].padEnd(38), result.rowCount));

const [after] = await sql`select
  (select count(*) from users)::int as users,
  (select count(*) from face_models)::int as face_models,
  (select count(*) from reference_inventories)::int as inventories_kept`;
console.log("after:", JSON.stringify(after));
