import type { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  emitMetric,
  enforceCsrf,
  recordAudit,
  requirePermission
} from "@/lib/security/apiHelpers";
import { isValidUuid } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError(400, "INVALID_TOKEN_ID", "Enrollment token ID must be a valid UUID", "id");
  }

  const auth = await requirePermission("agents:enroll", {
    action: "agent.token_revoked",
    resourceType: "enrollment_token",
    resourceId: id
  });
  if (!auth.ok) return auth.response;

  const reason = (request.nextUrl.searchParams.get("reason") ?? "Revoked by administrator").trim().slice(0, 200);

  const { data: existing, error: findErr } = await auth.supabase
    .from("agent_enrollment_tokens")
    .select("id, token_prefix, used_at, revoked_at")
    .eq("id", id)
    .maybeSingle();

  if (findErr) {
    return apiError(500, "TOKEN_LOOKUP_FAILED", "Failed to look up enrollment token");
  }
  if (!existing) {
    return apiError(404, "TOKEN_NOT_FOUND", "Enrollment token not found");
  }
  if (existing.used_at) {
    return apiError(409, "TOKEN_ALREADY_USED", "Token has already been redeemed by an agent");
  }
  if (existing.revoked_at) {
    return apiError(409, "TOKEN_ALREADY_REVOKED", "Token is already revoked");
  }

  const revokedAt = new Date().toISOString();
  const { error: updateErr } = await auth.supabase
    .from("agent_enrollment_tokens")
    .update({
      revoked_at: revokedAt,
      revocation_reason: reason
    })
    .eq("id", id);

  if (updateErr) {
    return apiError(500, "TOKEN_REVOKE_FAILED", "Failed to revoke enrollment token");
  }

  await recordAudit(auth.supabase, "agent.token_revoked", "enrollment_token", id, "allow", {
    token_prefix: existing.token_prefix,
    reason
  });

  emitMetric("aegis.agent.token_revoked", 1, { outcome: "allow" });
  return apiJson({
    id,
    status: "revoked",
    revoked_at: revokedAt
  });
}
