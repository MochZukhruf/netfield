import type { NextRequest } from "next/server";
import { apiError, apiJson, emitMetric, requirePermission } from "@/lib/security/apiHelpers";
import { isValidUuid } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

const ALLOWED_OUTCOMES = new Set(["success", "failure", "unknown"]);
const ALLOWED_SEVERITIES = new Set(["info", "low", "medium", "high", "critical"]);

interface NormalizedRow {
  event_id: string;
  raw_ref: string;
  schema_version: string;
  parser_version: string;
  agent_id: string;
  asset_id: string;
  hostname: string;
  source_event_id: string;
  observed_at: string;
  received_at: string;
  clock_skew_flagged: boolean;
  source: string;
  category: string;
  action: string;
  outcome: "success" | "failure" | "unknown";
  severity: "info" | "low" | "medium" | "high" | "critical";
  actor_user: string | null;
  source_ip: string | null;
  envelope: Record<string, unknown>;
}

function escapePostgrestIlike(value: string): string {
  return value.replace(/[%_,()]/g, "");
}

/**
 * Bounded PostgreSQL SIEM event search with keyset cursor pagination (FR-03 / US-02 / NFR-03).
 */
export async function GET(request: NextRequest) {
  const startedAt = performance.now();

  const auth = await requirePermission("events:read", {
    action: "events.search",
    resourceType: "normalized_events",
    resourceId: "*"
  });
  if (!auth.ok) return auth.response;

  const q = request.nextUrl.searchParams;
  const rawLimit = q.get("limit")?.trim() ?? "";
  let limit = 50;
  if (rawLimit !== "") {
    const parsed = Number.parseInt(rawLimit, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100) {
      return apiError(400, "INVALID_QUERY", "limit must be an integer between 1 and 100", "limit");
    }
    limit = parsed;
  }

  const outcome = q.get("outcome")?.trim().toLowerCase() ?? "";
  if (outcome && !ALLOWED_OUTCOMES.has(outcome)) {
    return apiError(400, "INVALID_QUERY", "outcome must be success, failure, or unknown", "outcome");
  }

  const severity = q.get("severity")?.trim().toLowerCase() ?? "";
  if (severity && !ALLOWED_SEVERITIES.has(severity)) {
    return apiError(400, "INVALID_QUERY", "severity must be info, low, medium, high, or critical", "severity");
  }

  const source = q.get("source")?.trim() ?? "";
  const category = q.get("category")?.trim() ?? "";
  const hostname = q.get("hostname")?.trim() ?? "";
  const actorUser = q.get("user")?.trim() ?? "";
  const search = q.get("q")?.trim() ?? "";
  const fromRaw = q.get("from")?.trim() ?? "";
  const toRaw = q.get("to")?.trim() ?? "";
  const cursorRaw = q.get("cursor")?.trim() ?? "";

  if (search.length > 256) {
    return apiError(400, "INVALID_QUERY", "q exceeds 256 characters", "q");
  }
  if (fromRaw && Number.isNaN(Date.parse(fromRaw))) {
    return apiError(400, "INVALID_QUERY", "from must be a valid ISO-8601 UTC timestamp", "from");
  }
  if (toRaw && Number.isNaN(Date.parse(toRaw))) {
    return apiError(400, "INVALID_QUERY", "to must be a valid ISO-8601 UTC timestamp", "to");
  }

  let cursorTime: string | null = null;
  let cursorId: string | null = null;
  if (cursorRaw) {
    const [tsPart, idPart] = cursorRaw.split("|");
    if (!tsPart || !idPart || Number.isNaN(Date.parse(tsPart)) || !isValidUuid(idPart)) {
      return apiError(400, "INVALID_QUERY", "cursor must follow '<iso_timestamp>|<uuid>' format", "cursor");
    }
    cursorTime = new Date(Date.parse(tsPart)).toISOString();
    cursorId = idPart;
  }

  let query = auth.supabase
    .from("normalized_events")
    .select(
      "event_id, raw_ref, schema_version, parser_version, agent_id, asset_id, hostname, source_event_id, observed_at, received_at, clock_skew_flagged, source, category, action, outcome, severity, actor_user, source_ip, envelope"
    )
    .is("purged_at", null)
    .order("observed_at", { ascending: false })
    .order("event_id", { ascending: false })
    .limit(limit + 1);

  if (outcome) query = query.eq("outcome", outcome);
  if (severity) query = query.eq("severity", severity);
  if (source) query = query.eq("source", source);
  if (category) query = query.eq("category", category);
  if (hostname) query = query.ilike("hostname", `%${escapePostgrestIlike(hostname)}%`);
  if (actorUser) query = query.ilike("actor_user", `%${escapePostgrestIlike(actorUser)}%`);
  if (fromRaw) query = query.gte("observed_at", new Date(Date.parse(fromRaw)).toISOString());
  if (toRaw) query = query.lte("observed_at", new Date(Date.parse(toRaw)).toISOString());

  if (search) {
    const safe = escapePostgrestIlike(search);
    if (safe) {
      query = query.or(
        `hostname.ilike.%${safe}%,actor_user.ilike.%${safe}%,source.ilike.%${safe}%,action.ilike.%${safe}%,source_event_id.ilike.%${safe}%`
      );
    }
  }

  if (cursorTime && cursorId) {
    query = query.or(
      `observed_at.lt.${cursorTime},and(observed_at.eq.${cursorTime},event_id.lt.${cursorId})`
    );
  }

  const { data, error } = await query;
  if (error) {
    emitMetric("aegis.siem.search", 1, { outcome: "error" });
    return apiError(500, "EVENTS_QUERY_FAILED", "Failed to query normalized event store");
  }

  const rows = (data ?? []) as NormalizedRow[];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const nextCursor = hasMore && last ? `${last.observed_at}|${last.event_id}` : null;

  const items = page.map((row) => ({
    schema_version: row.schema_version,
    event_id: row.event_id,
    source_event_id: row.source_event_id,
    agent_id: row.agent_id,
    asset_id: row.asset_id,
    observed_at: row.observed_at,
    received_at: row.received_at,
    clock_skew_flagged: row.clock_skew_flagged,
    source: row.source,
    category: row.category,
    action: row.action,
    outcome: row.outcome,
    severity: row.severity,
    host: {
      hostname: row.hostname || ((row.envelope?.host as { hostname?: string } | undefined)?.hostname ?? ""),
      os: (row.envelope?.host as { os?: string } | undefined)?.os
    },
    actor: {
      ...(row.envelope?.actor as Record<string, string> | undefined),
      user: row.actor_user ?? (row.envelope?.actor as { user?: string } | undefined)?.user
    },
    network: {
      ...(row.envelope?.network as Record<string, unknown> | undefined),
      source_ip: row.source_ip ?? (row.envelope?.network as { source_ip?: string } | undefined)?.source_ip
    },
    tags: Array.isArray(row.envelope?.tags) ? (row.envelope.tags as string[]) : [],
    raw_ref: row.raw_ref,
    parser_version: row.parser_version,
    demo_only: Boolean(row.envelope?.demo_only),
    raw_preview:
      typeof row.envelope?.raw_preview === "string" ? row.envelope.raw_preview : undefined
  }));

  emitMetric("aegis.siem.search", 1, { outcome: "allow" });
  emitMetric("aegis.siem.duration_ms", performance.now() - startedAt, { route: "search" });

  return apiJson({
    count: items.length,
    next_cursor: nextCursor,
    items
  });
}
