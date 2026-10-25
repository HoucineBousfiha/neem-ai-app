import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parsePasswordChange, passwordChangeCheck, RECENT_VERIFICATION_MINUTES } from "./password-change.ts";

describe("parsePasswordChange", () => {
  it("reads the new password and the optional current one", () => {
    assert.deepEqual(parsePasswordChange({ newPassword: "n", currentPassword: "c" }), { currentPassword: "c", newPassword: "n" });
    assert.deepEqual(parsePasswordChange({ newPassword: "n", currentPassword: "" }), { currentPassword: null, newPassword: "n" });
    assert.deepEqual(parsePasswordChange({ newPassword: "n" }), { currentPassword: null, newPassword: "n" });
  });

  it("refuses a body without a new password", () => {
    assert.equal(parsePasswordChange(null), null);
    assert.equal(parsePasswordChange({ currentPassword: "c" }), null);
    assert.equal(parsePasswordChange({ newPassword: 42 }), null);
  });
});

describe("passwordChangeCheck", () => {
  const without = { currentPassword: null, newPassword: "n" };

  it("checks the current password when one is given, however old the session", () => {
    assert.equal(passwordChangeCheck({ currentPassword: "c", newPassword: "n" }, null), "checkCurrent");
    assert.equal(passwordChangeCheck({ currentPassword: "c", newPassword: "n" }, 600), "checkCurrent");
  });

  it("allows no current password only right after the account was proven", () => {
    assert.equal(passwordChangeCheck(without, 0), "recentlyVerified");
    assert.equal(passwordChangeCheck(without, RECENT_VERIFICATION_MINUTES), "recentlyVerified");
    assert.equal(passwordChangeCheck(without, RECENT_VERIFICATION_MINUTES + 1), "reverify");
    assert.equal(passwordChangeCheck(without, null), "reverify");
    assert.equal(passwordChangeCheck(without, -1), "reverify");
  });
});
