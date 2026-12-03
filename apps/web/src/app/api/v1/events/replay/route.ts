import type { NextRequest } from "next/server";
import { getDemoFixtureBundle } from "@/lib/eventSchema";
import {
  apiError,
  apiJson,
  emitMetric,
  enforceCsrf,
  parseJsonBody,
  requirePermission
} from "@/lib/security/apiHelpers";
import { normalizeIngestRecord, type RawIngestRecord } from "@/lib/siem/normalizer";

export const dynamic = "force-dynamic";

interface ReplayBody {
  include_malformed_quarantine_test?: boolean;
  epoch?: number;
}

/**
 * Lab fixture replay endpoint (FR-03 / NFR-04).
 * Replays synthetic Windows Security / Sysmon / Linux auth fixtures through the real durable
 * PostgreSQL pipeline (raw_events -> ingestion_outbox -> normalized_events).
 * Re-running with the same epoch proves logical deduplication without duplicating rows.
 */
export async function POST(request: NextRequest) {
  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requirePermission("assets:write", {
    action: "siem.fixture_replay",
    resourceType: "normalized_events",
    resourceId: "lab-replay"
  });
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody<ReplayBody>(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const epoch =
    typeof parsed.data.epoch === "number" && Number.isInteger(parsed.data.epoch) && parsed.data.epoch >= 0
      ? parsed.data.epoch
      : 1;
  const includeBad = parsed.data.include_malformed_quarantine_test !== false;

  const bundle = getDemoFixtureBundle();
  const nowMs = Date.now();

  const rawRecords: RawIngestRecord[] = bundle.events.map((evt) => ({
    source_channel: "aegis.envelope",
    epoch,
    source_event_id: evt.source_event_id,
    observed_at: evt.observed_at,
    hostname: evt.host?.hostname,
    os: evt.host?.os,
    raw_payload: evt as unknown as Record<string, unknown>,
    demo_only: true
  }));

  if (includeBad) {
    rawRecords.push({
      source_channel: "windows.security",
      epoch,
      source_event_id: `malformed-quarantine-epoch${epoch}-001`,
      observed_at: "not-a-valid-rfc3339-timestamp",
      hostname: "lab-win-01.internal",
      raw_payload: "CORRUPT_RECORD EventID=4625 invalid_timestamp=12/01/2026",
      demo_only: true
    });
  }

  const prepared = rawRecords.map((rec) =>
    normalizeIngestRecord(rec, {
      defaultHostname: "lab-win-01.internal",
      defaultOs: "windows",
      nowMs
    })
  );

  const { data, error } = await auth.supabase.rpc("aegis_replay_lab_fixtures", {
    p_records: prepared
  });

  if (error) {
    emitMetric("aegis.siem.replay", 1, { outcome: "error" });
    return apiError(500, "REPLAY_FAILED", "Failed to replay synthetic fixtures into SIEM pipeline");
  }

  emitMetric("aegis.siem.replay", prepared.length, { outcome: "allow" });
  return apiJson(data, 200);
}
