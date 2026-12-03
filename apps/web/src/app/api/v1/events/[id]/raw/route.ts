import type { NextRequest } from "next/server";
import { apiError, apiJson, recordAudit, requirePermission } from "@/lib/security/apiHelpers";
import { isValidUuid } from "@/lib/security/rbac";
import { decodePostgresBytea } from "@/lib/siem/normalizer";

export const dynamic = "force-dynamic";

/**
 * Restricted raw telemetry bytes retrieval (FR-03 / SEC-03 / SEC-06).
 * Accepts either a `raw_events.id` or a `normalized_events.event_id` UUID.
 * Strictly requires `events:read_raw` (Investigator / Administrator) and audits every request.
 */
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

  let rawId = id;
  let { data, error } = await auth.supabase
    .from("raw_events")
    .select(
      "id, agent_id, asset_id, source_channel, epoch, source_event_id, observed_at, received_at, sha256_hex, retention_hold, purged_at, raw_bytes"
    )
    .eq("id", rawId)
    .maybeSingle();

  // If caller passed a normalized_events.event_id, resolve its raw_ref seamlessly
  if (!error && !data) {
    const { data: normRow } = await auth.supabase
      .from("normalized_events")
      .select("raw_ref")
      .eq("event_id", id)
      .maybeSingle();

    if (normRow?.raw_ref) {
      rawId = normRow.raw_ref;
      const second = await auth.supabase
        .from("raw_events")
        .select(
          "id, agent_id, asset_id, source_channel, epoch, source_event_id, observed_at, received_at, sha256_hex, retention_hold, purged_at, raw_bytes"
        )
        .eq("id", rawId)
        .maybeSingle();
      data = second.data;
      error = second.error;
    }
  }

  if (error) {
    return apiError(500, "RAW_EVENT_QUERY_FAILED", "Failed to retrieve restricted raw event");
  }
  if (!data) {
    await recordAudit(auth.supabase, "events.read_raw", "raw_event", id, "allow", { found: false });
    return apiError(404, "RAW_EVENT_NOT_FOUND", "Raw event record was not found");
  }

  await recordAudit(auth.supabase, "events.read_raw", "raw_event", data.id, "allow", {
    found: true,
    sha256_hex: data.sha256_hex,
    purged: Boolean(data.purged_at)
  });

  return apiJson({
    raw_event: {
      id: data.id,
      agent_id: data.agent_id,
      asset_id: data.asset_id,
      source_channel: data.source_channel,
      epoch: data.epoch,
      source_event_id: data.source_event_id,
      observed_at: data.observed_at,
      received_at: data.received_at,
      sha256_hex: data.sha256_hex,
      retention_hold: data.retention_hold,
      purged_at: data.purged_at,
      raw_text: data.purged_at ? "[PURGED BY RETENTION POLICY]" : decodePostgresBytea(data.raw_bytes)
    }
  });
}
