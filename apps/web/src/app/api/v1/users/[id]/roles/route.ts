import type { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  emitMetric,
  enforceCsrf,
  parseJsonBody,
  requirePermission
} from "@/lib/security/apiHelpers";
import { isValidRole, isValidUuid } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

interface UpdateAccessBody {
  role?: string;
  is_active?: boolean;
  response_approver?: boolean;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError(400, "INVALID_USER_ID", "Target user ID must be a valid UUID", "id");
  }

  const auth = await requirePermission("users:manage", {
    action: "rbac.access_updated",
    resourceType: "user",
    resourceId: id
  });
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody<UpdateAccessBody>(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const role = typeof parsed.data.role === "string" ? parsed.data.role.trim().toLowerCase() : "";
  if (!isValidRole(role)) {
    return apiError(
      400,
      "INVALID_ROLE",
      "role must be one of: administrator, analyst, investigator, viewer",
      "role"
    );
  }
  if (typeof parsed.data.is_active !== "boolean") {
    return apiError(400, "INVALID_INPUT", "is_active must be a boolean", "is_active");
  }
  const responseApprover = Boolean(parsed.data.response_approver);

  const { data, error } = await auth.supabase.rpc("aegis_update_user_access", {
    p_target_user_id: id,
    p_role_name: role,
    p_is_active: parsed.data.is_active,
    p_response_approver: responseApprover
  });

  if (error) {
    const msg = error.message || "";
    if (msg.includes("LAST_ADMIN_PROTECTED")) {
      emitMetric("aegis.rbac.update", 1, { outcome: "last_admin_protected" });
      return apiError(
        409,
        "LAST_ADMIN_PROTECTED",
        "Cannot demote or disable the last active administrator"
      );
    }
    if (msg.includes("USER_NOT_FOUND")) {
      return apiError(404, "USER_NOT_FOUND", "Target operator account not found");
    }
    if (msg.includes("FORBIDDEN")) {
      return apiError(403, "FORBIDDEN", "Permission 'users:manage' is required");
    }
    emitMetric("aegis.rbac.update", 1, { outcome: "error" });
    return apiError(500, "RBAC_UPDATE_FAILED", "Failed to update operator access controls");
  }

  emitMetric("aegis.rbac.update", 1, { outcome: "allow", role });
  return apiJson({ updated: data });
}
