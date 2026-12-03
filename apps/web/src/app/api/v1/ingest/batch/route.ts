import type { NextRequest } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import {
  apiError,
  apiJson,
  checkRateLimit,
  emitMetric,
  getClientKey,
  parseJsonBody
} from "@/lib/security/apiHelpers";
import { hashTokenSha256 } from "@/lib/security/tokens";
import { normalizeIngestRecord, type RawIngestRecord } from "@/lib/siem/normalizer";

export const dynamic = "force-dynamic";

interface IngestBatchBody {
  hostname?: string;
  os?: string;
  spool_depth?: number;
  records?: RawIngestRecord[];
}

function extractAgentBearer(request: NextRequest): string | null {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token.startsWith("aegis_agt_") || token.length < 40 || token.length > 160) {
    return null;
  }
  return token;
}

/**
 * Durable authenticated agent batch ingestion endpoint (FR-02 / FR-03 / NFR-04).
 * - Bounded batch (<= 100 records, <= 512 KiB)
 * - Logical deduplication on (agent_id, source_channel, epoch, source_event_id)
 * - Malformed records quarantined in `ingestion_outbox` without dropping valid sibling records
 */
export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  const limit = checkRateLimit(getClientKey(request, "siem-ingest"), 120, 60_000);
  if (!limit.allowed) {
    emitMetric("aegis.siem.ingest", 1, { outcome: "rate_limited" });
    return apiError(429, "RATE_LIMITED", `Ingest rate limit exceeded. Retry after ${limit.retryAfterSec}s.`);
  }

  if (!isSupabaseServerConfigured()) {
    return apiError(503, "BACKEND_UNCONFIGURED", "Supabase platform backend is not configured");
  }

  const rawKey = extractAgentBearer(request);
  if (!rawKey) {
    emitMetric("aegis.siem.ingest", 1, { outcome: "unauthenticated" });
    return apiError(401, "INVALID_AGENT_CREDENTIAL", "Valid Bearer agent credential is required");
  }

  const parsed = await parseJsonBody<IngestBatchBody>(request, 512 * 1024);
  if (!parsed.ok) return parsed.response;

  const records = parsed.data.records;
  if (!Array.isArray(records) || records.length === 0) {
    return apiError(400, "INVALID_BATCH", "records must be a non-empty array (1..100 records)", "records");
  }
  if (records.length > 100) {
    return apiError(400, "BATCH_TOO_LARGE", "records batch exceeds maximum of 100 events per request", "records");
  }

  const spoolDepth =
    typeof parsed.data.spool_depth === "number" && Number.isFinite(parsed.data.spool_depth)
      ? Math.max(0, Math.min(1_000_000, Math.round(parsed.data.spool_depth)))
      : 0;

  const nowMs = Date.now();
  const prepared = records.map((rec) =>
    normalizeIngestRecord(rec, {
      defaultHostname: parsed.data.hostname,
      defaultOs: parsed.data.os,
      nowMs
    })
  );

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("aegis_ingest_agent_batch", {
    p_secret_hash: hashTokenSha256(rawKey),
    p_spool_depth: spoolDepth,
    p_records: prepared
  });

  if (error) {
    const msg = error.message || "";
    if (msg.includes("AGENT_REVOKED")) {
      emitMetric("aegis.siem.ingest", 1, { outcome: "revoked" });
      return apiError(401, "AGENT_REVOKED", "Agent credential has been revoked");
    }
    if (msg.includes("AGENT_CREDENTIAL_EXPIRED")) {
      emitMetric("aegis.siem.ingest", 1, { outcome: "expired" });
      return apiError(401, "AGENT_CREDENTIAL_EXPIRED", "Agent credential has expired");
    }
    if (msg.includes("INVALID_AGENT_CREDENTIAL")) {
      emitMetric("aegis.siem.ingest", 1, { outcome: "invalid" });
      return apiError(401, "INVALID_AGENT_CREDENTIAL", "Agent credential is invalid");
    }
    emitMetric("aegis.siem.ingest", 1, { outcome: "error" });
    return apiError(500, "INGEST_FAILED", "Failed to persist telemetry batch durably");
  }

  emitMetric("aegis.siem.ingest", records.length, { outcome: "allow" });
  emitMetric("aegis.siem.duration_ms", performance.now() - startedAt, { route: "batch" });

  return apiJson(data, 200);
}
