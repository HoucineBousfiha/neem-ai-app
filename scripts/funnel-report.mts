// Prints the funnel and the free-credit abuse signals from the `events` table.
//   npm run db:funnel            (last 30 days)
//   npm run db:funnel -- 7       (last 7 days)
//
// Funnel: how many people reached each step, and what share of the sign-ups that is.
// Abuse: the free credit is once per mailbox (free_credit_claims), so the way around it is a new
// mailbox. Signs of it: sign-ups from throwaway-mail domains, a domain whose sign-ups use the free
// simulation and never buy, and free simulations climbing faster than purchases.
import { neon } from "@neondatabase/serverless";

process.loadEnvFile();

const days = Number(process.argv[2] ?? 30);
if (!Number.isInteger(days) || days < 1) throw new Error("Days must be a whole number, e.g. npm run db:funnel -- 7");
const sql = neon(process.env.DATABASE_URL!);
const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

// Common throwaway-mail domains. Not exhaustive: an unknown domain with many sign-ups and no
// purchases (the table below) is the stronger sign.
const DISPOSABLE = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "sharklasers.com", "10minutemail.com",
  "temp-mail.org", "tempmail.com", "tempmail.net", "tempmailo.com", "yopmail.com", "yopmail.fr",
  "trashmail.com", "getnada.com", "nada.email", "maildrop.cc", "dispostable.com", "throwawaymail.com",
  "fakeinbox.com", "mintemail.com", "mohmal.com", "emailondeck.com", "moakt.com", "tmail.ws",
  "mail.tm", "mail.gw", "spamgourmet.com", "burnermail.io", "inboxkitten.com", "1secmail.com",
]);

const FUNNEL = [
  ["signed_up", "Signed up"],
  ["skin_described", "Described their skin"],
  ["product_scanned", "Scanned a product"],
  ["simulation_started", "Started a simulation"],
  ["simulation_completed", "Got a finished simulation"],
  ["routine_saved", "Saved a routine"],
  ["paywall_viewed", "Saw the paywall"],
  ["plus_started", "Bought Neem Plus"],
] as const;

const people = await sql`
  select name, count(distinct user_id)::int as people, count(*)::int as times
  from events where created_at >= ${since} group by name`;
const byName = new Map(people.map((r) => [r.name as string, r as { people: number; times: number }]));
const signedUp = byName.get("signed_up")?.people ?? 0;

console.log(`\nNeem funnel, last ${days} days (since ${since.slice(0, 10)})\n`);
for (const [name, label] of FUNNEL) {
  const row = byName.get(name) ?? { people: 0, times: 0 };
  const share = signedUp ? `${Math.round((row.people / signedUp) * 100)}%`.padStart(5) : "    –";
  console.log(`  ${label.padEnd(28)} ${String(row.people).padStart(6)} people ${share}   (${row.times} times)`);
}
// People who deleted their account count in "times" only (their events no longer name them).

const [outcomes] = await sql`
  select
    count(*) filter (where name = 'simulation_completed' and props->>'tier' = 'free')::int as free_done,
    count(*) filter (where name = 'simulation_failed' and props->>'tier' = 'free')::int as free_failed,
    count(*) filter (where name = 'simulation_completed' and props->>'tier' = 'plus')::int as plus_done,
    count(*) filter (where name = 'simulation_failed' and props->>'tier' = 'plus')::int as plus_failed,
    count(*) filter (where name = 'plus_cancelled')::int as cancelled,
    count(*) filter (where name = 'plus_ended')::int as ended
  from events where created_at >= ${since}`;
console.log(`\n  Free simulations: ${outcomes.free_done} finished, ${outcomes.free_failed} failed`);
console.log(`  Plus simulations: ${outcomes.plus_done} finished, ${outcomes.plus_failed} failed`);
console.log(`  Plus: ${outcomes.cancelled} turned off renewal, ${outcomes.ended} ended`);

console.log(`\nFree credit\n`);
const credit = await sql`
  select props->>'freeCredit' as status, count(*)::int as n
  from events where name = 'signed_up' and created_at >= ${since} group by 1 order by 2 desc`;
for (const row of credit) {
  const note = row.status === "ineligible" ? " (an email that already had its free credit)" : "";
  console.log(`  ${String(row.status).padEnd(12)} ${String(row.n).padStart(6)}${note}`);
}

const domains = await sql`
  with s as (
    select user_id, props->>'emailDomain' as domain
    from events where name = 'signed_up' and created_at >= ${since}
  )
  select
    coalesce(s.domain, '(none)') as domain,
    count(*)::int as signups,
    count(*) filter (where exists (select 1 from events e where e.user_id = s.user_id and e.name = 'free_credit_used'))::int as used_free,
    count(*) filter (where exists (select 1 from events e where e.user_id = s.user_id and e.name = 'plus_started'))::int as bought
  from s group by 1 order by 2 desc limit 15`;
console.log(`\nSign-ups by email domain (top 15)\n`);
console.log(`  ${"domain".padEnd(26)} sign-ups  used free  bought`);
for (const row of domains) {
  const flag = DISPOSABLE.has(row.domain as string) ? "  ← throwaway mail" : "";
  console.log(`  ${String(row.domain).padEnd(26)} ${String(row.signups).padStart(8)} ${String(row.used_free).padStart(10)} ${String(row.bought).padStart(7)}${flag}`);
}

const daily = await sql`
  select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
    count(*) filter (where name = 'signed_up')::int as signups,
    count(*) filter (where name = 'free_credit_used')::int as free_used,
    count(*) filter (where name = 'plus_started')::int as bought
  from events where created_at >= ${since} group by 1 order by 1 desc limit 14`;
console.log(`\nLast 14 days\n`);
console.log(`  day         sign-ups  free used  bought`);
for (const row of daily) {
  console.log(`  ${row.day}  ${String(row.signups).padStart(8)} ${String(row.free_used).padStart(10)} ${String(row.bought).padStart(7)}`);
}
console.log("");
