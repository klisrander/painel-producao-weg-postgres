import { getSession } from "./session";
import { cookie, cookieHeader, cookieName, random } from "./security";

const RETRY_PAUSE_SECONDS = 10 * 60;
export const SIGNED_OUT_PAUSE_SECONDS = 8 * 60 * 60;

export function autoSsoEnabled() {
  return process.env.OIDC_AUTO_SSO === "true";
}

export function autoSsoPauseCookieName() {
  return cookieName() + "-sso-pause";
}

export function pauseAutoSso(
  response: Response,
  seconds = RETRY_PAUSE_SECONDS,
) {
  response.headers.append(
    "Set-Cookie",
    cookieHeader(autoSsoPauseCookieName(), random(), seconds),
  );
}

export function resumeAutoSso(response: Response) {
  response.headers.append(
    "Set-Cookie",
    cookieHeader(autoSsoPauseCookieName(), "", 0),
  );
}

export async function shouldStartAutoSso(req: Request) {
  if (!autoSsoEnabled() || cookie(req, autoSsoPauseCookieName())) return false;
  try {
    return !(await getSession(req));
  } catch {
    return false;
  }
}
