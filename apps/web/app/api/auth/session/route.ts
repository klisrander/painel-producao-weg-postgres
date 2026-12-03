import { NextResponse } from "next/server";
import { getSession } from "../../../../lib/session";
export const runtime = "nodejs";
function diagnose(
  reason:
    | "local_session_missing"
    | "local_session_unavailable"
    | "api_rejected"
    | "api_unavailable",
  status: number,
) {
  if (process.env.NODE_ENV === "development")
    console.warn(
      JSON.stringify({ event: "auth_session_failed", reason, status }),
    );
}
export async function GET(req: Request) {
  let stage: "session" | "api" = "session";
  try {
    const s = await getSession(req);
    if (!s) {
      diagnose("local_session_missing", 401);
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }
    stage = "api";
    const res = await fetch(
      (process.env.API_INTERNAL_URL || "http://localhost:4000") + "/me",
      {
        headers: { Authorization: "Bearer " + s.tokens.accessToken },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!res.ok) {
      diagnose("api_rejected", res.status);
      return NextResponse.json(
        { authenticated: false },
        { status: res.status },
      );
    }
    return NextResponse.json(
      {
        authenticated: true,
        principal: await res.json(),
        idleExpiresAt: s.last + 15 * 60000,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    diagnose(
      stage === "api" ? "api_unavailable" : "local_session_unavailable",
      503,
    );
    return NextResponse.json({ code: "service_unavailable" }, { status: 503 });
  }
}
