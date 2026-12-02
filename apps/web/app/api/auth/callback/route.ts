import { NextResponse } from "next/server";
import * as oidc from "openid-client";
import { provider, store, createSession } from "../../../../lib/session";
import {
  autoSsoEnabled,
  pauseAutoSso,
  resumeAutoSso,
} from "../../../../lib/auto-sso";
import {
  digest,
  unseal,
  cookie,
  cookieHeader,
  cookieName,
  appOrigin,
} from "../../../../lib/security";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const res = NextResponse.redirect(appOrigin() + "/");
  res.headers.append("Set-Cookie", cookieHeader(cookieName() + "-flow", "", 0));
  let silent = false;
  try {
    const f = cookie(req, cookieName() + "-flow");
    if (!f) throw Error();
    const value = await (await store()).getDel("panel:flow:" + digest(f));
    if (!value) throw Error();
    const flow = await unseal<{
        state: string;
        nonce: string;
        verifier: string;
        silent?: boolean;
      }>(value),
      url = new URL(appOrigin() + "/api/auth/callback");
    silent = flow.silent === true;
    url.search = new URL(req.url).search;
    const tokens = await oidc.authorizationCodeGrant(await provider(), url, {
      pkceCodeVerifier: flow.verifier,
      expectedState: flow.state,
      expectedNonce: flow.nonce,
      idTokenExpected: true,
    });
    const sid = await createSession(
      {
        accessToken: tokens.access_token,
        expiresAt: Date.now() + (tokens.expires_in || 60) * 1000,
        refreshToken: tokens.refresh_token,
        idToken: tokens.id_token,
      },
      {
        issuer: tokens.claims()!.iss,
        subject: tokens.claims()!.sub,
        sid:
          typeof tokens.claims()!.sid === "string"
            ? (tokens.claims()!.sid as string)
            : undefined,
      },
    );
    res.headers.append("Set-Cookie", cookieHeader(cookieName(), sid, 8 * 3600));
    resumeAutoSso(res);
    return res;
  } catch (error) {
    // The OIDC client validates state before reporting authorization errors.
    const interactionRequired =
      silent &&
      error instanceof oidc.AuthorizationResponseError &&
      [
        "login_required",
        "interaction_required",
        "consent_required",
        "account_selection_required",
      ].includes(error.error);
    if (!interactionRequired)
      res.headers.set("Location", appOrigin() + "/?auth=failed");
    if (autoSsoEnabled()) pauseAutoSso(res);
    return res;
  }
}
