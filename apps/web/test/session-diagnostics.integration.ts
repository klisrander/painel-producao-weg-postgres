import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { GET as session } from "../app/api/auth/session/route";
import { createSession, closeStore } from "../lib/session";
import { random } from "../lib/security";

test(
  "session diagnostics distinguish missing cookies from API rejection without exposing tokens",
  { skip: !process.env.TEST_REDIS_URL },
  async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, {
      NODE_ENV: "development",
      REDIS_URL: process.env.TEST_REDIS_URL,
      SESSION_ENCRYPTION_KEY: random(),
    });
    const warn = console.warn;
    const logs: string[] = [];
    const marker = "SYNTHETIC_ACCESS_TOKEN_MUST_NOT_APPEAR_IN_LOGS";
    let status = 401,
      requests = 0,
      forwarded = "";
    const upstream = createServer((request, response) => {
      requests++;
      forwarded = request.headers.authorization || "";
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify(
          status === 200 ? { name: "synthetic" } : { code: "unauthenticated" },
        ),
      );
    });
    await new Promise<void>((resolve) =>
      upstream.listen(0, "127.0.0.1", resolve),
    );
    process.env.API_INTERNAL_URL = `http://127.0.0.1:${(upstream.address() as { port: number }).port}`;
    console.warn = (message) => logs.push(String(message));
    try {
      const request = (sid?: string) =>
        new Request("http://localhost:3000/api/auth/session", {
          headers: sid ? { cookie: `panel=${sid}` } : {},
        });
      const missing = await session(request());
      assert.equal(missing.status, 401);
      assert.deepEqual(await missing.json(), { authenticated: false });
      assert.equal(requests, 0);
      const sid = await createSession({
        accessToken: marker,
        expiresAt: Date.now() + 120000,
      });
      const rejected = await session(request(sid));
      assert.equal(rejected.status, 401);
      assert.deepEqual(await rejected.json(), { authenticated: false });
      assert.equal(forwarded, `Bearer ${marker}`);
      assert.deepEqual(
        logs.map((line) => JSON.parse(line)),
        [
          {
            event: "auth_session_failed",
            reason: "local_session_missing",
            status: 401,
          },
          { event: "auth_session_failed", reason: "api_rejected", status: 401 },
        ],
      );
      for (const secret of [marker, sid, process.env.SESSION_ENCRYPTION_KEY!])
        assert.equal(logs.join("\n").includes(secret), false);
      status = 200;
      const accepted = await session(request(sid));
      assert.equal(accepted.status, 200);
      assert.equal((await accepted.json()).authenticated, true);
      assert.equal(logs.length, 2);
      Object.assign(process.env, { NODE_ENV: "production" });
      const silent = await session(request());
      assert.equal(silent.status, 401);
      assert.equal(logs.length, 2);
    } finally {
      console.warn = warn;
      upstream.closeAllConnections();
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
      await closeStore();
      for (const key of [
        "NODE_ENV",
        "REDIS_URL",
        "SESSION_ENCRYPTION_KEY",
        "API_INTERNAL_URL",
      ]) {
        if (originalEnv[key] === undefined) delete process.env[key];
        else process.env[key] = originalEnv[key];
      }
    }
  },
);
