// Grants and revokes Neem admin access (the admin dashboard; PLAN.md 7.2). The person must have a
// Neem account in the Clerk instance of CLERK_SECRET_KEY (signed up in the app or on /admin); their
// row is created from Clerk when they haven't used the app yet.
//   npm run admin                         (list admins)
//   npm run admin -- grant someone@example.com
//   npm run admin -- revoke someone@example.com
// Uses DATABASE_URL from .env: point it at the database you mean to change.
import { neon } from "@neondatabase/serverless";

process.loadEnvFile();
const sql = neon(process.env.DATABASE_URL!);

const [command, email] = process.argv.slice(2);

type ClerkUser = { id: string; first_name: string | null; last_name: string | null; image_url: string; email_addresses: { id: string; email_address: string }[]; primary_email_address_id: string | null };

/** The Clerk account with this email, in the instance the server checks sign-ins against. */
async function clerkUserFor(address: string) {
  const url = `https://api.clerk.com/v1/users?email_address=${encodeURIComponent(address)}`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` } });
  if (!response.ok) throw new Error(`Clerk answered ${response.status} for the user lookup (check CLERK_SECRET_KEY).`);
  const found = (await response.json()) as ClerkUser[];
  if (found.length > 1) throw new Error(`Several Clerk accounts use ${address}; grant by user id in the database instead.`);
  return found[0] ?? null;
}

async function userIdFor(address: string | undefined) {
  if (!address) throw new Error("Give the account's email: npm run admin -- grant someone@example.com");
  // The Clerk id, not the email, is what the API sees: a row for the same email from another Clerk
  // instance (e.g. production keys against this database) wouldn't make this sign-in an admin.
  const user = await clerkUserFor(address);
  if (!user) throw new Error(`No Neem account with the email ${address} in this Clerk instance. They need to sign up once first.`);
  const email = user.email_addresses.find((entry) => entry.id === user.primary_email_address_id)?.email_address ?? address;
  // Same columns as the app's first sign-in (upsertUser); the free credit stays pending until then.
  await sql`insert into users (id, email, first_name, last_name, image_url) values (${user.id}, ${email}, ${user.first_name}, ${user.last_name}, ${user.image_url}) on conflict (id) do nothing`;
  return user.id;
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
