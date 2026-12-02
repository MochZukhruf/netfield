import type { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  emitMetric,
  enforceCsrf,
  parseJsonBody,
  requirePermission
} from "@/lib/security/apiHelpers";
import { isValidUuid } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

interface RevokeBody {
  reason?: string;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError(400, "INVALID_AGENT_ID", "Agent ID must be a valid UUID", "id");
  }

  const auth = await requirePermission("agents:enroll", {
    action: "agent.revoked",
    resourceType: "agent",
    resourceId: id
  });
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody<RevokeBody>(request, 4 * 1024);
  if (!parsed.ok) return parsed.response;

  const reason = typeof parsed.data.reason === "string" ? parsed.data.reason.trim() : "";
  if (reason.length < 4 || reason.length > 256) {
    return apiError(
      400,
      "INVALID_INPUT",
      "A revocation reason between 4 and 256 characters is required",
      "reason"
    );
  }

  const { data, error } = await auth.supabase.rpc("aegis_revoke_agent", {
    p_agent_id: id,
    p_reason: reason
  });

  if (error) {
    const msg = error.message || "";
    if (msg.includes("AGENT_NOT_FOUND")) {
      return apiError(404, "AGENT_NOT_FOUND", "Agent record not found");
    }
    if (msg.includes("FORBIDDEN")) {
      return apiError(403, "FORBIDDEN", "Permission 'agents:enroll' is required");
    }
    emitMetric("aegis.agent.revoke", 1, { outcome: "error" });
    return apiError(500, "AGENT_REVOKE_FAILED", "Failed to revoke agent credentials");
  }

  emitMetric("aegis.agent.revoke", 1, { outcome: "allow" });
  return apiJson({ revoked: data });
}
