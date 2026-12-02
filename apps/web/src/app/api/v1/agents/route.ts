import { apiError, apiJson, requirePermission } from "@/lib/security/apiHelpers";
import { computeAssetFreshness, hasPermission } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

interface AgentJoinRow {
  id: string;
  asset_id: string;
  agent_version: string;
  status: string;
  last_heartbeat_at: string | null;
  spool_depth: number;
  enrolled_at: string;
  assets:
    | { hostname: string; os_family: string; os_version: string }
    | { hostname: string; os_family: string; os_version: string }[]
    | null;
}

interface CredRow {
  agent_id: string;
  cert_fingerprint: string;
  issued_at: string;
  expires_at: string;
  revoked_at: string | null;
  revocation_reason: string | null;
}

export async function GET() {
  const auth = await requirePermission("assets:read", {
    action: "agents.list",
    resourceType: "agent",
    resourceId: "*"
  });
  if (!auth.ok) return auth.response;

  const canSeeCreds = hasPermission(auth.profile, "agents:enroll");

  const [agentsRes, credsRes] = await Promise.all([
    auth.supabase
      .from("agents")
      .select("id, asset_id, agent_version, status, last_heartbeat_at, spool_depth, enrolled_at, assets(hostname, os_family, os_version)")
      .order("enrolled_at", { ascending: false })
      .limit(200),
    canSeeCreds
      ? auth.supabase
          .from("agent_credentials")
          .select("agent_id, cert_fingerprint, issued_at, expires_at, revoked_at, revocation_reason")
          .order("issued_at", { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [], error: null })
  ]);

  if (agentsRes.error || credsRes.error) {
    return apiError(500, "AGENTS_QUERY_FAILED", "Failed to load agent registry");
  }

  const credsByAgent = new Map<string, CredRow>();
  for (const row of (credsRes.data ?? []) as CredRow[]) {
    if (!credsByAgent.has(row.agent_id)) {
      credsByAgent.set(row.agent_id, row);
    }
  }

  const nowMs = Date.now();
  const items = ((agentsRes.data ?? []) as AgentJoinRow[]).map((agent) => {
    const assetObj = Array.isArray(agent.assets) ? agent.assets[0] : agent.assets;
    const freshness =
      agent.status === "revoked"
        ? "revoked"
        : computeAssetFreshness(agent.last_heartbeat_at, nowMs);
    return {
      id: agent.id,
      asset_id: agent.asset_id,
      hostname: assetObj?.hostname ?? "unknown",
      os_family: assetObj?.os_family ?? "other",
      os_version: assetObj?.os_version ?? "",
      agent_version: agent.agent_version,
      status: agent.status,
      heartbeat_freshness: freshness,
      last_heartbeat_at: agent.last_heartbeat_at,
      spool_depth: agent.spool_depth,
      enrolled_at: agent.enrolled_at,
      credential: canSeeCreds ? (credsByAgent.get(agent.id) ?? null) : undefined
    };
  });

  return apiJson({
    count: items.length,
    items
  });
}
