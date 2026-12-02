import type { NextRequest } from "next/server";
import {
  apiJson,
  authenticateRequest,
  emitMetric,
  enforceCsrf,
  recordAudit
} from "@/lib/security/apiHelpers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const auth = await authenticateRequest();
  if (!auth.ok) return auth.response;

  await recordAudit(auth.supabase, "auth.logout", "session", auth.profile.id, "allow", {
    username: auth.profile.username
  });
  await auth.supabase.auth.signOut();
  emitMetric("aegis.auth.logout", 1, { outcome: "allow" });

  return apiJson({ logged_out: true });
}
