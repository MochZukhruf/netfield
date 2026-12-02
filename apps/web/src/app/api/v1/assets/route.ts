import type { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  emitMetric,
  enforceCsrf,
  parseJsonBody,
  requirePermission
} from "@/lib/security/apiHelpers";
import {
  computeAssetFreshness,
  validateHostname,
  validateIdentifier,
  validateOsFamily
} from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

interface AssetRow {
  id: string;
  hostname: string;
  os_family: string;
  os_version: string;
  status: string;
  first_seen_at: string;
  last_seen_at: string;
  updated_at: string;
  metadata: Record<string, unknown>;
}

interface IdentifierRow {
  asset_id: string;
  id_type: string;
  id_value: string;
  observed_at: string;
}

interface SnapshotRow {
  id: string;
  asset_id: string;
  collected_at: string;
  package_count: number;
  packages: Array<{ name: string; version?: string }>;
}

interface AgentRow {
  id: string;
  asset_id: string;
  agent_version: string;
  status: string;
  last_heartbeat_at: string | null;
  spool_depth: number;
}

export async function GET(request: NextRequest) {
  const auth = await requirePermission("assets:read", {
    action: "assets.list",
    resourceType: "asset",
    resourceId: "*"
  });
  if (!auth.ok) return auth.response;

  const q = request.nextUrl.searchParams;
  const search = (q.get("q") ?? "").trim().toLowerCase();
  const statusFilter = (q.get("status") ?? "").trim().toLowerCase();

  if (search.length > 128) {
    return apiError(400, "INVALID_QUERY", "q exceeds 128 characters", "q");
  }
  if (statusFilter && !["online", "stale", "offline", "unknown"].includes(statusFilter)) {
    return apiError(400, "INVALID_QUERY", "status must be online, stale, offline, or unknown", "status");
  }

  const [assetsRes, idsRes, snapsRes, agentsRes] = await Promise.all([
    auth.supabase
      .from("assets")
      .select("id, hostname, os_family, os_version, status, first_seen_at, last_seen_at, updated_at, metadata")
      .order("last_seen_at", { ascending: false })
      .limit(200),
    auth.supabase
      .from("asset_identifiers")
      .select("asset_id, id_type, id_value, observed_at")
      .limit(500),
    auth.supabase
      .from("asset_software_snapshots")
      .select("id, asset_id, collected_at, package_count, packages")
      .order("collected_at", { ascending: false })
      .limit(300),
    auth.supabase
      .from("agents")
      .select("id, asset_id, agent_version, status, last_heartbeat_at, spool_depth")
      .order("enrolled_at", { ascending: false })
      .limit(300)
  ]);

  if (assetsRes.error || idsRes.error || snapsRes.error || agentsRes.error) {
    return apiError(500, "ASSETS_QUERY_FAILED", "Failed to load asset inventory");
  }

  const idsByAsset = new Map<string, IdentifierRow[]>();
  for (const row of (idsRes.data ?? []) as IdentifierRow[]) {
    const list = idsByAsset.get(row.asset_id) ?? [];
    list.push(row);
    idsByAsset.set(row.asset_id, list);
  }

  const latestSnapByAsset = new Map<string, SnapshotRow>();
  for (const row of (snapsRes.data ?? []) as SnapshotRow[]) {
    if (!latestSnapByAsset.has(row.asset_id)) {
      latestSnapByAsset.set(row.asset_id, row);
    }
  }

  const agentsByAsset = new Map<string, AgentRow[]>();
  for (const row of (agentsRes.data ?? []) as AgentRow[]) {
    const list = agentsByAsset.get(row.asset_id) ?? [];
    list.push(row);
    agentsByAsset.set(row.asset_id, list);
  }

  const nowMs = Date.now();
  const items = ((assetsRes.data ?? []) as AssetRow[])
    .map((asset) => {
      const identifiers = idsByAsset.get(asset.id) ?? [];
      const linkedAgents = agentsByAsset.get(asset.id) ?? [];
      const latestSnapshot = latestSnapByAsset.get(asset.id) ?? null;

      // Prefer most recent agent heartbeat when available, otherwise asset.last_seen_at
      const newestHeartbeat = linkedAgents
        .map((a) => a.last_heartbeat_at)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1);
      const effectiveLastSeen =
        newestHeartbeat && Date.parse(newestHeartbeat) > Date.parse(asset.last_seen_at)
          ? newestHeartbeat
          : asset.last_seen_at;

      const freshness = computeAssetFreshness(effectiveLastSeen, nowMs);

      return {
        ...asset,
        effective_status: freshness,
        effective_last_seen_at: effectiveLastSeen,
        identifiers,
        agents: linkedAgents,
        latest_software_snapshot: latestSnapshot
      };
    })
    .filter((asset) => {
      if (statusFilter && asset.effective_status !== statusFilter) return false;
      if (!search) return true;
      const haystack = [
        asset.id,
        asset.hostname,
        asset.os_family,
        asset.os_version,
        ...asset.identifiers.map((i) => `${i.id_type}:${i.id_value}`)
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(search);
    });

  const summary = {
    total: items.length,
    online: items.filter((a) => a.effective_status === "online").length,
    stale: items.filter((a) => a.effective_status === "stale").length,
    offline: items.filter((a) => a.effective_status === "offline").length,
    unknown: items.filter((a) => a.effective_status === "unknown").length
  };

  return apiJson({
    summary,
    count: items.length,
    items
  });
}

interface UpsertAssetBody {
  hostname?: string;
  os_family?: string;
  os_version?: string;
  identifier_type?: string;
  identifier_value?: string;
  metadata?: Record<string, unknown>;
  packages?: Array<{ name: string; version?: string }>;
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requirePermission("assets:write", {
    action: "asset.upsert",
    resourceType: "asset",
    resourceId: "new"
  });
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody<UpsertAssetBody>(request, 64 * 1024);
  if (!parsed.ok) return parsed.response;

  const hostname = typeof parsed.data.hostname === "string" ? parsed.data.hostname.trim() : "";
  const osFamily = typeof parsed.data.os_family === "string" ? parsed.data.os_family.trim().toLowerCase() : "";
  const osVersion = typeof parsed.data.os_version === "string" ? parsed.data.os_version.trim().slice(0, 128) : "";
  const idType = typeof parsed.data.identifier_type === "string" ? parsed.data.identifier_type.trim().toLowerCase() : "machine_id";
  const idValue = typeof parsed.data.identifier_value === "string" ? parsed.data.identifier_value.trim() : "";

  const hostErr = validateHostname(hostname);
  if (hostErr) return apiError(400, "INVALID_INPUT", hostErr, "hostname");

  const osErr = validateOsFamily(osFamily);
  if (osErr) return apiError(400, "INVALID_INPUT", osErr, "os_family");

  const idErr = validateIdentifier(idType, idValue);
  if (idErr) return apiError(400, "INVALID_INPUT", idErr, "identifier_value");

  let packages: Array<{ name: string; version: string }> | null = null;
  if (Array.isArray(parsed.data.packages)) {
    if (parsed.data.packages.length > 500) {
      return apiError(400, "INVALID_INPUT", "packages snapshot limited to 500 entries", "packages");
    }
    packages = parsed.data.packages
      .filter((p) => p && typeof p.name === "string" && p.name.trim().length > 0)
      .map((p) => ({
        name: p.name.trim().slice(0, 128),
        version: typeof p.version === "string" ? p.version.trim().slice(0, 64) : "unknown"
      }));
  }

  const metadata =
    parsed.data.metadata && typeof parsed.data.metadata === "object" && !Array.isArray(parsed.data.metadata)
      ? parsed.data.metadata
      : {};

  const { data, error } = await auth.supabase.rpc("aegis_upsert_asset", {
    p_hostname: hostname,
    p_os_family: osFamily,
    p_os_version: osVersion,
    p_identifier_type: idType,
    p_identifier_value: idValue,
    p_metadata: metadata,
    p_packages: packages
  });

  if (error) {
    emitMetric("aegis.assets.upsert", 1, { outcome: "error" });
    return apiError(500, "ASSET_UPSERT_FAILED", "Failed to register or update asset identity");
  }

  const result = data as { created: boolean; hostname_changed: boolean; asset_id: string };
  emitMetric("aegis.assets.upsert", 1, {
    outcome: result.created ? "created" : result.hostname_changed ? "renamed" : "updated"
  });
  emitMetric("aegis.assets.duration_ms", performance.now() - startedAt, { route: "upsert" });

  return apiJson(result, result.created ? 201 : 200);
}
