// Sends a real push through Firebase to check the whole path (FCM → APNs → device):
//   npm run push:test -- [email]
// Each of the account's registered devices gets "your simulation is ready" for the account's latest
// completed simulation, in that device's app language; tapping it opens that simulation. Without an
// email, the most recently registered device's account is used. Prints FCM's answer per device.
import { neon } from "@neondatabase/serverless";

import { sendFcm } from "../src/lib/server/fcm.ts";
import { simulationReadyMessage } from "../src/lib/server/simulation-message.ts";

const sql = neon(process.env.DATABASE_URL!);
const email = process.argv[2];

const [owner] = email
  ? await sql`select id, email from users where lower(email) = lower(${email})`
  : await sql`select u.id, u.email from push_devices d join users u on u.id = d.user_id order by d.updated_at desc limit 1`;
if (!owner) {
  console.log(email ? `No account for ${email}.` : "No device is registered yet: allow notifications in the app (turn on a reminder, or “Notify me” on Preparing).");
  process.exit(1);
}

const devices = await sql`select id, token, platform, locale from push_devices where user_id = ${owner.id}`;
if (devices.length === 0) {
  console.log(`${owner.email} has no registered device: allow notifications in the app first.`);
  process.exit(1);
}
const [sim] = await sql`
  select s.id, coalesce(s.product_snapshot->>'name', s.product_snapshot->>'brand') as product
  from simulations s where s.user_id = ${owner.id} and s.status = 'completed' order by s.created_at desc limit 1`;
if (!sim) {
  console.log(`${owner.email} has no completed simulation to open.`);
  process.exit(1);
}

for (const device of devices) {
  const label = `${device.platform} (${device.locale}) …${String(device.token).slice(-6)}`;
  try {
    const result = await sendFcm(simulationReadyMessage(device as never, { id: sim.id, productName: sim.product }));
    console.log(`${label}: ${result === "sent" ? "sent ✓" : "token no longer valid (unregistered)"}`);
  } catch (err) {
    console.log(`${label}: failed — ${err instanceof Error ? err.message : err}`);
  }
}
