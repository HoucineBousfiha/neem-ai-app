import { deferTask } from "expo-server";

// After a change, the API nudges the live server (PLAN.md 7.10), which takes the notes the database
// kept and tells the screens concerned. Sent once the answer is on its way, so nobody waits for it;
// a nudge that is lost only makes the news late (the live server also looks on its own).

const url = process.env.REALTIME_URL;
const secret = process.env.REALTIME_SECRET;
const TIMEOUT_MS = 2000;

async function nudge() {
  try {
    await fetch(`${url}/nudge`, { method: "POST", headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    // Not running (local development), or slow: nothing depends on it.
  }
}

/** Something may have changed: call it before the request's answer is returned. */
export function nudgeLive() {
  if (!url || !secret) return;
  try {
    deferTask(nudge);
  } catch {
    void nudge();
  }
}
