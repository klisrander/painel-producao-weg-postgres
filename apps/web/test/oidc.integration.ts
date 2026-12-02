import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mockProvider } from "./mock-oidc.mjs";
import { GET as startLogin } from "../app/api/auth/login/route";
import { GET as callback } from "../app/api/auth/callback/route";
import { POST as logout } from "../app/api/auth/logout/route";
import { POST as activity } from "../app/api/auth/activity/route";
import { random, digest } from "../lib/security";
import {
  createSession,
  getSession,
  closeStore,
  store,
  IDLE_MS,
} from "../lib/session";
import { POST as backchannel } from "../app/api/auth/backchannel/route";
import { GET as backend } from "../app/api/backend/[...path]/route";
import { shouldStartAutoSso, autoSsoPauseCookieName } from "../lib/auto-sso";
const redis = process.env.TEST_REDIS_URL;
const login = (silent = false) =>
  startLogin(
    new Request(
      "http://localhost:3000/api/auth/login" + (silent ? "?mode=silent" : ""),
    ),
  );
test(
  "OIDC code/PKCE/nonce/state, one-use flows and server-only sessions",
  { skip: !redis },
  async () => {
    Object.assign(process.env, {
      NODE_ENV: "test",
      REDIS_URL: redis,
      OIDC_ALLOW_HTTP_TEST: "true",
      APP_URL: "http://localhost:3000",
      OIDC_CLIENT_ID: "synthetic-client",
      OIDC_CLIENT_SECRET: "synthetic-test-only",
      OIDC_AUTO_SSO: "false",
      SESSION_ENCRYPTION_KEY: random(),
    });
    const provider = await mockProvider();
    process.env.OIDC_ISSUER = provider.issuer;
    let forwardedPath = "",
      forwardedAuthorization = "";
    const upstream = createServer((request, response) => {
      forwardedPath = request.url || "";
      forwardedAuthorization = request.headers.authorization || "";
      response.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      response.setHeader(
        "Content-Disposition",
        'attachment; filename="synthetic.xlsx"',
      );
      response.end("synthetic-xlsx-body");
    });
    await new Promise<void>((resolve) =>
      upstream.listen(0, "127.0.0.1", resolve),
    );
    process.env.API_INTERNAL_URL =
      "http://127.0.0.1:" + (upstream.address() as { port: number }).port;
    try {
      const response = await login(),
        url = response.headers.get("Location")!;
      assert.equal(
        new URL(url).searchParams.get("code_challenge_method"),
        "S256",
      );
      assert.equal(new URL(url).searchParams.get("scope"), "openid profile");
      const flow = response.headers.get("Set-Cookie")!.split(";")[0],
        returnUrl = provider.issue(url),
        request = new Request(returnUrl, { headers: { cookie: flow } }),
        accepted = await callback(request);
      assert.equal(accepted.headers.get("Location"), "http://localhost:3000/");
      const cookies = accepted.headers.getSetCookie();
      const sessionCookie = cookies
        .find((c) => c.startsWith("panel="))!
        .split(";")[0];
      assert.equal(sessionCookie.includes("synthetic-access-token"), false);
      assert.match(cookies.join(";"), /HttpOnly/);
      const s = await getSession(
        new Request("http://localhost:3000", {
          headers: { cookie: sessionCookie },
        }),
      );
      assert.equal(s?.tokens.accessToken, "synthetic-access-token");
      const exportPath = {
        params: Promise.resolve({ path: ["export", "production", "xlsx"] }),
      };
      const report = await backend(
        new Request(
          "http://localhost:3000/api/backend/export/production/xlsx?areaId=synthetic",
          { headers: { cookie: sessionCookie } },
        ),
        exportPath,
      );
      assert.equal(report.status, 200);
      assert.equal(await report.text(), "synthetic-xlsx-body");
      assert.match(
        report.headers.get("content-type") || "",
        /spreadsheetml.sheet/,
      );
      assert.equal(
        report.headers.get("content-disposition"),
        'attachment; filename="synthetic.xlsx"',
      );
      assert.equal(forwardedPath, "/export/production/xlsx?areaId=synthetic");
      assert.equal(forwardedAuthorization, "Bearer synthetic-access-token");
      assert.equal(
        (
          await backend(
            new Request(
              "http://localhost:3000/api/backend/export/production/xlsx",
            ),
            exportPath,
          )
        ).status,
        401,
      );
      assert.equal(
        (
          await backend(
            new Request("http://localhost:3000/api/backend/export/../xlsx", {
              headers: { cookie: sessionCookie },
            }),
            { params: Promise.resolve({ path: ["export", "..", "xlsx"] }) },
          )
        ).status,
        404,
      );
      assert.equal(
        (await callback(request)).headers.get("Location"),
        "http://localhost:3000/?auth=failed",
      );
      const evil = await activity(
        new Request("http://localhost:3000/api/auth/activity", {
          method: "POST",
          headers: { cookie: sessionCookie, origin: "https://evil.invalid" },
        }),
      );
      assert.equal(evil.status, 403);
      const sessionId = sessionCookie.slice("panel=".length),
        key = "panel:session:" + digest(sessionId),
        r = await store();
      const before = await r.hGet(key, "last");
      await getSession(
        new Request("http://localhost:3000", {
          headers: { cookie: sessionCookie },
        }),
      );
      assert.equal(await r.hGet(key, "last"), before);
      await r.hSet(key, "last", String(Date.now() - IDLE_MS));
      assert.equal(
        await getSession(
          new Request("http://localhost:3000", {
            headers: { cookie: sessionCookie },
          }),
        ),
        null,
      );
      for (const overrides of [
        { nonce: "wrong" },
        { aud: "wrong" },
        { __wrongSignature: true },
      ]) {
        const next = await login(),
          location = next.headers.get("Location")!,
          binding = next.headers.get("Set-Cookie")!.split(";")[0];
        assert.equal(
          (
            await callback(
              new Request(provider.issue(location, overrides), {
                headers: { cookie: binding },
              }),
            )
          ).headers.get("Location"),
          "http://localhost:3000/?auth=failed",
        );
      }

      const rotating = await createSession({
        accessToken: "old-access",
        expiresAt: Date.now() - 1000,
        refreshToken: "synthetic-refresh-token",
      });
      const rotatingRequest = () =>
        new Request("http://localhost:3000", {
          headers: { cookie: "panel=" + rotating },
        });
      const results = await Promise.all(
        Array.from({ length: 6 }, () => getSession(rotatingRequest())),
      );
      assert.equal(provider.refreshExchanges, 1);
      assert.ok(
        results.every(
          (s) => s?.tokens.accessToken === "synthetic-refreshed-access",
        ),
      );
      const identitySession = await createSession(
        { accessToken: "valid-access", expiresAt: Date.now() + 300000 },
        {
          issuer: provider.issuer,
          subject: "synthetic-subject",
          sid: "synthetic-sid",
        },
      );
      const token = await provider.logoutToken();
      const logoutRequest = () =>
        new Request("http://localhost:3000/api/auth/backchannel", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ logout_token: token }),
        });
      assert.equal((await backchannel(logoutRequest())).status, 200);
      assert.equal(
        await getSession(
          new Request("http://localhost:3000", {
            headers: { cookie: "panel=" + identitySession },
          }),
        ),
        null,
      );
      assert.equal((await backchannel(logoutRequest())).status, 400);
    } finally {
      await closeStore();
      await provider.close();
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
    }
  },
);

test(
  "automatic SSO preserves OIDC validation, falls back once and respects sign-out",
  { skip: !redis },
  async (t) => {
    Object.assign(process.env, {
      NODE_ENV: "test",
      REDIS_URL: redis,
      OIDC_ALLOW_HTTP_TEST: "true",
      APP_URL: "http://localhost:3000",
      OIDC_CLIENT_ID: "synthetic-client",
      OIDC_CLIENT_SECRET: "synthetic-test-only",
      OIDC_AUTO_SSO: "true",
      SESSION_ENCRYPTION_KEY: random(),
    });
    const provider = await mockProvider();
    process.env.OIDC_ISSUER = provider.issuer;
    const entry = (cookie = "") =>
      new Request("http://localhost:3000", { headers: { cookie } });
    const responseCookie = (response: Response, name: string) =>
      response.headers
        .getSetCookie()
        .find((value) => value.startsWith(name + "="))
        ?.split(";")[0];
    const errorCallback = (
      authorization: string,
      error: string,
      state?: string,
    ) => {
      const params = new URL(authorization).searchParams;
      const url = new URL(params.get("redirect_uri")!);
      url.search = new URLSearchParams({
        error,
        state: state ?? params.get("state")!,
      }).toString();
      return url.href;
    };
    try {
      await t.test(
        "the feature flag gates automatic entry and prompt=none",
        async () => {
          assert.equal(await shouldStartAutoSso(entry()), true);
          process.env.OIDC_AUTO_SSO = "false";
          assert.equal(await shouldStartAutoSso(entry()), false);
          const response = await login(true);
          assert.equal(
            new URL(response.headers.get("Location")!).searchParams.has(
              "prompt",
            ),
            false,
          );
          process.env.OIDC_AUTO_SSO = "true";
        },
      );

      await t.test(
        "a valid SSO code creates an opaque server-side session",
        async () => {
          const response = await login(true),
            authorization = response.headers.get("Location")!,
            params = new URL(authorization).searchParams,
            binding = responseCookie(response, "panel-flow")!;
          assert.equal(params.get("prompt"), "none");
          assert.equal(params.get("code_challenge_method"), "S256");
          assert.equal(params.get("scope"), "openid profile");
          assert.ok(responseCookie(response, autoSsoPauseCookieName()));
          const accepted = await callback(
            new Request(provider.issue(authorization), {
              headers: { cookie: binding },
            }),
          );
          assert.equal(
            accepted.headers.get("Location"),
            "http://localhost:3000/",
          );
          const session = responseCookie(accepted, "panel")!;
          assert.ok(session);
          assert.equal(session.includes("synthetic-access-token"), false);
          assert.match(
            accepted.headers
              .getSetCookie()
              .find((value) =>
                value.startsWith(autoSsoPauseCookieName() + "="),
              )!,
            /Max-Age=0/,
          );
          const key = "panel:session:" + digest(session.slice("panel=".length)),
            r = await store(),
            before = await r.hGet(key, "last");
          assert.equal(await shouldStartAutoSso(entry(session)), false);
          assert.equal(await r.hGet(key, "last"), before);
          await r.hSet(key, "last", String(Date.now() - IDLE_MS));
          assert.equal(await getSession(entry(session)), null);
        },
      );

      for (const error of [
        "login_required",
        "interaction_required",
        "consent_required",
        "account_selection_required",
      ]) {
        await t.test(
          error + " returns to manual sign-in without a redirect loop",
          async () => {
            const response = await login(true),
              authorization = response.headers.get("Location")!,
              binding = responseCookie(response, "panel-flow")!,
              exchanges = provider.exchanges;
            const accepted = await callback(
              new Request(errorCallback(authorization, error), {
                headers: { cookie: binding },
              }),
            );
            assert.equal(
              accepted.headers.get("Location"),
              "http://localhost:3000/",
            );
            assert.equal(responseCookie(accepted, "panel"), undefined);
            assert.equal(provider.exchanges, exchanges);
            const pause = responseCookie(accepted, autoSsoPauseCookieName())!;
            assert.ok(pause);
            assert.equal(await shouldStartAutoSso(entry(pause)), false);
            assert.match(accepted.headers.getSetCookie().join(";"), /HttpOnly/);
            assert.match(
              accepted.headers.getSetCookie().join(";"),
              /Max-Age=600/,
            );
            const replay = await callback(
              new Request(errorCallback(authorization, error), {
                headers: { cookie: binding },
              }),
            );
            assert.equal(
              replay.headers.get("Location"),
              "http://localhost:3000/?auth=failed",
            );
          },
        );
      }

      await t.test(
        "forged state and unexpected provider errors remain failures",
        async () => {
          for (const [error, state] of [
            ["login_required", "forged-state"],
            ["access_denied", undefined],
          ]) {
            const response = await login(true),
              accepted = await callback(
                new Request(
                  errorCallback(
                    response.headers.get("Location")!,
                    error!,
                    state,
                  ),
                  {
                    headers: {
                      cookie: responseCookie(response, "panel-flow")!,
                    },
                  },
                ),
              );
            assert.equal(
              accepted.headers.get("Location"),
              "http://localhost:3000/?auth=failed",
            );
            assert.equal(responseCookie(accepted, "panel"), undefined);
          }
        },
      );

      await t.test(
        "silent sign-in still rejects invalid nonce and signature",
        async () => {
          for (const overrides of [
            { nonce: "wrong" },
            { __wrongSignature: true },
          ]) {
            const response = await login(true),
              accepted = await callback(
                new Request(
                  provider.issue(response.headers.get("Location")!, overrides),
                  {
                    headers: {
                      cookie: responseCookie(response, "panel-flow")!,
                    },
                  },
                ),
              );
            assert.equal(
              accepted.headers.get("Location"),
              "http://localhost:3000/?auth=failed",
            );
            assert.equal(responseCookie(accepted, "panel"), undefined);
          }
        },
      );

      await t.test(
        "explicit sign-out removes the session and pauses automatic entry",
        async () => {
          const sid = await createSession({
            accessToken: "synthetic-access-token",
            expiresAt: Date.now() + 300000,
            idToken: "synthetic-id-token",
          });
          const signedOut = await logout(
            new Request("http://localhost:3000/api/auth/logout", {
              method: "POST",
              headers: {
                cookie: "panel=" + sid,
                origin: "http://localhost:3000",
                accept: "application/json",
              },
            }),
          );
          assert.equal(signedOut.status, 200);
          const destination = new URL((await signedOut.json()).url);
          assert.equal(destination.pathname, "/realms/synthetic/logout");
          assert.equal(
            destination.searchParams.get("post_logout_redirect_uri"),
            "http://localhost:3000",
          );
          assert.equal(await getSession(entry("panel=" + sid)), null);
          const pause = responseCookie(signedOut, autoSsoPauseCookieName())!;
          assert.equal(await shouldStartAutoSso(entry(pause)), false);
          assert.match(
            signedOut.headers.getSetCookie().join(";"),
            /Max-Age=28800/,
          );
          const manual = await login();
          assert.equal(
            new URL(manual.headers.get("Location")!).searchParams.has("prompt"),
            false,
          );
        },
      );
    } finally {
      process.env.OIDC_AUTO_SSO = "false";
      await closeStore();
      await provider.close();
    }
  },
);
