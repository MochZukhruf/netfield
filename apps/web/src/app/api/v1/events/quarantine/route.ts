import { apiError, apiJson, requirePermission } from "@/lib/security/apiHelpers";

export const dynamic = "force-dynamic";

interface OutboxRow {
  id: number;
  raw_event_id: string;
  state: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  processed_at: string | null;
  raw_events:
    | {
        source_channel: string;
        source_event_id: string;
        sha256_hex: string;
        observed_at: string;
        received_at: string;
      }
    | Array<{
        source_channel: string;
        source_event_id: string;
        sha256_hex: string;
        observed_at: string;
        received_at: string;
      }>
    | null;
}

/**
 * Lists quarantined malformed records isolated by the SIEM ingestion pipeline (FR-03).
 * Restricted to principals holding `audit:read` (Investigator / Administrator).
 */
export async function GET() {
  const auth = await requirePermission("audit:read", {
    action: "siem.quarantine_list",
    resourceType: "ingestion_outbox",
    resourceId: "quarantined"
  });
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("ingestion_outbox")
    .select(
      "id, raw_event_id, state, attempts, last_error, created_at, processed_at, raw_events(source_channel, source_event_id, sha256_hex, observed_at, received_at)"
    )
    .eq("state", "quarantined")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return apiError(500, "QUARANTINE_QUERY_FAILED", "Failed to load quarantined ingestion records");
  }

  const items = ((data ?? []) as OutboxRow[]).map((row) => {
    const raw = Array.isArray(row.raw_events) ? row.raw_events[0] : row.raw_events;
    return {
      outbox_id: row.id,
      raw_event_id: row.raw_event_id,
      state: row.state,
      attempts: row.attempts,
      last_error: row.last_error ?? "Validation error",
      created_at: row.created_at,
      processed_at: row.processed_at,
      source_channel: raw?.source_channel ?? "unknown",
      source_event_id: raw?.source_event_id ?? "unknown",
      sha256_hex: raw?.sha256_hex ?? ""
    };
  });

  return apiJson({
    count: items.length,
    items
  });
}
