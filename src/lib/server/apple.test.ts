/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { describe, it } from "node:test";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
process.env.APPLE_TEAM_ID = "TEAM123456";
process.env.APPLE_KEY_ID = "KEY1234567";
process.env.APPLE_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString().replace(/\n/g, "\\n");

const { revokeAppleAuthorization } = await import("./apple.ts");

const idToken = (sub: string) => `x.${Buffer.from(JSON.stringify({ sub })).toString("base64url")}.y`;

/** Apple's two endpoints, answering for `sub`; returns the forms the module posted. */
function fakeApple(sub: string) {
  const calls: { path: string; form: URLSearchParams }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push({ path, form: new URLSearchParams(init.body as string) });
    if (path === "/auth/token") return Response.json({ refresh_token: "refresh-1", access_token: "access-1", id_token: idToken(sub) });
    return new Response(null, { status: 200 });
  }) as typeof fetch;
  return calls;
}

describe("revokeAppleAuthorization", () => {
  it("exchanges the code and revokes the refresh token with a valid ES256 client secret", async () => {
    const calls = fakeApple("apple-user-1");
    assert.equal(await revokeAppleAuthorization("code-1", "apple-user-1"), "revoked");
    assert.deepEqual(
      calls.map((c) => c.path),
      ["/auth/token", "/auth/revoke"],
    );
    assert.equal(calls[0].form.get("code"), "code-1");
    assert.equal(calls[1].form.get("token"), "refresh-1");
    assert.equal(calls[1].form.get("token_type_hint"), "refresh_token");

    const [header, payload, signature] = calls[0].form.get("client_secret")!.split(".");
    assert.deepEqual(JSON.parse(Buffer.from(header, "base64url").toString()), { alg: "ES256", kid: "KEY1234567" });
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    assert.equal(claims.iss, "TEAM123456");
    assert.equal(claims.aud, "https://appleid.apple.com");
    const valid = verify("sha256", Buffer.from(`${header}.${payload}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"));
    assert.equal(valid, true);
  });

  it("never revokes another Apple ID than the account's", async () => {
    const calls = fakeApple("someone-else");
    assert.equal(await revokeAppleAuthorization("code-2", "apple-user-1"), "other_apple_id");
    assert.deepEqual(
      calls.map((c) => c.path),
      ["/auth/token"],
    );
  });
});
