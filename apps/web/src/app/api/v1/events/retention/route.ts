import type { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  emitMetric,
  enforceCsrf,
  parseJsonBody,
  requirePermission
} from "@/lib/security/apiHelpers";

export const dynamic = "force-dynamic";

interface RetentionBody {
  retention_days?: number;
  dry_run?: boolean;
}

/**
 * Configurable SIEM retention dry-run & purge policy (NFR-08).
 * Excludes any `raw_events` marked `retention_hold = TRUE` (case-held evidence).
 */
export async function POST(request: NextRequest) {
  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requirePermission("users:manage", {
    action: "siem.retention",
    resourceType: "raw_events",
    resourceId: "policy"
  });
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody<RetentionBody>(request, 4 * 1024);
  if (!parsed.ok) return parsed.response;

  const retentionDays =
    typeof parsed.data.retention_days === "number" && Number.isFinite(parsed.data.retention_days)
      ? Math.round(parsed.data.retention_days)
      : 7;

  if (retentionDays < 1 || retentionDays > 3650) {
    return apiError(400, "INVALID_INPUT", "retention_days must be between 1 and 3650", "retention_days");
  }

  const dryRun = parsed.data.dry_run !== false;

  const { data, error } = await auth.supabase.rpc("aegis_run_siem_retention", {
    p_retention_days: retentionDays,
    p_dry_run: dryRun
  });

  if (error) {
    emitMetric("aegis.siem.retention", 1, { outcome: "error", dry_run: String(dryRun) });
    return apiError(500, "RETENTION_FAILED", "Failed to execute SIEM retention policy");
  }

  emitMetric("aegis.siem.retention", 1, { outcome: "allow", dry_run: String(dryRun) });
  return apiJson(data, 200);
}
