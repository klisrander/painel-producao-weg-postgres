import Panel from "./panel";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { appOrigin } from "../lib/security";
import { autoSsoEnabled, shouldStartAutoSso } from "../lib/auto-sso";

export default async function Page() {
  // Request-time rendering also keeps the feature flag configurable at runtime.
  const incoming = await headers();
  if (autoSsoEnabled()) {
    const request = new Request(appOrigin(), {
      headers: { cookie: incoming.get("cookie") || "" },
    });
    if (await shouldStartAutoSso(request)) {
      redirect("/api/auth/login?mode=silent");
    }
  }
  return <Panel />;
}
