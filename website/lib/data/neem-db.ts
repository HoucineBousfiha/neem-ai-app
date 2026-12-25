// What `@/db` is for the app's queries copied into neem/ (tsconfig: "@neem/db"): the website's
// read-only connection, made on first use. The copies only run SELECTs; the role can do nothing else.
import "server-only";

import { readDb } from "./db";

type ReadDb = ReturnType<typeof readDb>;

export const db = new Proxy({} as ReadDb, {
  get(_, prop) {
    const target = readDb();
    const value = Reflect.get(target, prop, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});
