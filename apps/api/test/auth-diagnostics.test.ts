import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Reflector } from "@nestjs/core";
import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { AccessGuard } from "../dist/auth.js";
import { mappingSchema } from "../src/policy.js";

test("JWT failures stay unauthorized and diagnostics reveal only categories in development", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = {
    ...(await exportJWK(publicKey)),
    kid: "synthetic",
    alg: "RS256",
  };
  const server = createServer((_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const original = process.env.NODE_ENV;
  const warn = console.warn;
  const logs: string[] = [];
  const issuer = "https://issuer.example.invalid";
  const audience = "synthetic-panel-api";
  const marker = "SYNTHETIC_PROFILE_MUST_NOT_APPEAR_IN_LOGS";
  const tokens: string[] = [];
  console.warn = (message) => logs.push(String(message));
  try {
    Object.assign(process.env, { NODE_ENV: "test" });
    const guard = new AccessGuard(
      {
        issuer,
        audience,
        jwks: `http://127.0.0.1:${(server.address() as { port: number }).port}/certs`,
        mapping: mappingSchema.parse({
          clientId: "synthetic-client",
          groupsClaim: "groups",
          scopeClaim: "unitScopes",
          grants: [],
        }),
        introspection: false,
        introspectionClientId: undefined,
        introspectionSecret: undefined,
        port: 4000,
      },
      new Reflector(),
    );
    Object.assign(process.env, { NODE_ENV: "development" });
    async function sign(iss = issuer, aud = audience, expired = false) {
      const token = await new SignJWT({ name: marker, groups: [marker] })
        .setProtectedHeader({ alg: "RS256", kid: "synthetic" })
        .setIssuer(iss)
        .setAudience(aud)
        .setSubject("synthetic-subject")
        .setIssuedAt()
        .setExpirationTime(Math.floor(Date.now() / 1000) + (expired ? -60 : 60))
        .sign(privateKey);
      tokens.push(token);
      return token;
    }
    function context(token: string) {
      const request = { headers: { authorization: `Bearer ${token}` } };
      return {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => context,
        getClass: () => AccessGuard,
      } as unknown as ExecutionContext;
    }
    assert.equal(await guard.canActivate(context(await sign())), true);
    assert.equal(logs.length, 0);
    for (const token of [
      await sign(issuer, "wrong-audience"),
      await sign("https://wrong-issuer.example.invalid"),
      await sign(issuer, audience, true),
    ]) {
      await assert.rejects(
        guard.canActivate(context(token)),
        (error: unknown) => {
          assert.ok(error instanceof UnauthorizedException);
          assert.equal(error.getStatus(), 401);
          assert.deepEqual(error.getResponse(), { code: "unauthenticated" });
          return true;
        },
      );
    }
    assert.deepEqual(
      logs.map((line) => JSON.parse(line)),
      ["audience_mismatch", "issuer_mismatch", "token_expired"].map(
        (reason) => ({
          event: "auth_token_rejected",
          reason,
        }),
      ),
    );
    for (const secret of [...tokens, marker, issuer, audience])
      assert.equal(logs.join("\n").includes(secret), false);
    Object.assign(process.env, { NODE_ENV: "production" });
    await assert.rejects(
      guard.canActivate(context(await sign(issuer, "wrong-audience"))),
      UnauthorizedException,
    );
    assert.equal(
      logs.length,
      3,
      "production must not emit development diagnostics",
    );
  } finally {
    console.warn = warn;
    if (original === undefined) delete process.env.NODE_ENV;
    else Object.assign(process.env, { NODE_ENV: original });
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
