import type { NextRequest } from "next/server";
import { apiError, apiJson, recordAudit, requirePermission } from "@/lib/security/apiHelpers";
import { isValidUuid } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError(400, "INVALID_EVENT_ID", "Event ID must be a valid UUID", "id");
  }

  const auth = await requirePermission("events:read_raw", {
    action: "events.read_raw",
    resourceType: "raw_event",
    resourceId: id
  });
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("raw_events")
    .select("id, agent_id, asset_id, source_channel, epoch, source_event_id, observed_at, received_at, sha256_hex, retention_hold, raw_bytes")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return apiError(500, "RAW_EVENT_QUERY_FAILED", "Failed to retrieve restricted raw event");
  }
  if (!data) {
    await recordAudit(auth.supabase, "events.read_raw", "raw_event", id, "allow", { found: false });
    return apiError(404, "RAW_EVENT_NOT_FOUND", "Raw event record was not found");
  }

  await recordAudit(auth.supabase, "events.read_raw", "raw_event", id, "allow", {
    found: true,
    sha256_hex: data.sha256_hex
  });

  return apiJson({ raw_event: data });
}
