// Grants and revokes Neem admin access (the admin dashboard; PLAN.md 7.2). The person must have
// signed in to Neem once, so their account exists.
//   npm run admin                         (list admins)
//   npm run admin -- grant someone@example.com
//   npm run admin -- revoke someone@example.com
// Uses DATABASE_URL from .env: point it at the database you mean to change.
import { neon } from "@neondatabase/serverless";

process.loadEnvFile();
const sql = neon(process.env.DATABASE_URL!);

const [command, email] = process.argv.slice(2);

async function userIdFor(address: string | undefined) {
  if (!address) throw new Error("Give the account's email: npm run admin -- grant someone@example.com");
  const rows = await sql`select id from users where lower(email) = lower(${address}) and deleted_at is null`;
  if (rows.length === 0) throw new Error(`No Neem account with the email ${address}. They need to sign in once first.`);
  if (rows.length > 1) throw new Error(`Several accounts use ${address}; grant by user id in the database instead.`);
  return rows[0].id as string;
}

if (command === "grant") {
  const userId = await userIdFor(email);
  await sql`insert into admins (user_id, granted_by) values (${userId}, 'script') on conflict (user_id) do nothing`;
  await sql`insert into admin_actions (admin_id, action, subject_type, subject_id) values ('script', 'admin.grant', 'user', ${userId})`;
  console.log(`${email} is now a Neem admin.`);
} else if (command === "revoke") {
  const userId = await userIdFor(email);
  await sql`delete from admins where user_id = ${userId}`;
  await sql`insert into admin_actions (admin_id, action, subject_type, subject_id) values ('script', 'admin.revoke', 'user', ${userId})`;
  console.log(`${email} is no longer a Neem admin.`);
} else if (command === undefined) {
  const rows = await sql`select u.email, a.created_at from admins a join users u on u.id = a.user_id order by a.created_at`;
  if (rows.length === 0) console.log("No admins yet: npm run admin -- grant someone@example.com");
  for (const row of rows) console.log(`${row.email}  (since ${new Date(row.created_at as string).toISOString().slice(0, 10)})`);
} else {
  throw new Error(`Unknown command "${command}". Use grant, revoke, or nothing to list.`);
}
