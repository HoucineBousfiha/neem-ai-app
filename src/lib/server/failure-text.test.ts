import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { failureText } from "./failure-text.ts";

describe("failureText", () => {
  it("gives a failed query's database error, not its parameters", () => {
    const cause = Object.assign(new Error('relation "x" does not exist'), { code: "42P01" });
    const err = new Error("Failed query: insert into skin_profiles ...\nparams: user_1,my private description", { cause });
    assert.equal(failureText(err), 'database error 42P01: relation "x" does not exist');
  });

  it("keeps other errors' messages", () => {
    assert.equal(failureText(new Error("boom")), "boom");
    assert.equal(failureText("plain"), "plain");
  });
});
