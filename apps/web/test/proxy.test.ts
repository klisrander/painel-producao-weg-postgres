import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

test("development enables React debugging while production retains a strict script policy", () => {
  const previous = process.env.NODE_ENV;
  try {
    for (const environment of ["development", "production", "test"]) {
      Object.assign(process.env, { NODE_ENV: environment });
      const response = proxy(new NextRequest("http://localhost:3000"));
      const policy = response.headers.get("Content-Security-Policy")!;
      const script = policy
        .split(";")
        .find((part) => part.trim().startsWith("script-src"))!;
      assert.equal(
        script.includes("'unsafe-eval'"),
        environment === "development",
      );
      assert.equal(script.includes("'unsafe-inline'"), false);
      const nonce = response.headers.get("x-middleware-request-x-nonce")!;
      assert.match(nonce, /^[A-Za-z0-9+/]{22}==$/);
      assert.ok(script.includes("'nonce-" + nonce + "'"));
      assert.equal(
        response.headers.get("x-middleware-request-content-security-policy"),
        policy,
      );
      assert.ok(policy.includes("frame-ancestors 'none'"));
      assert.equal(response.headers.get("Cache-Control"), "no-store");
    }
  } finally {
    if (previous === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Object.assign(process.env, { NODE_ENV: previous });
  }
});
