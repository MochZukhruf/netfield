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
import { validateHostname } from "@/lib/security/rbac";
import { hashTokenSha256 } from "@/lib/security/tokens";

export const dynamic = "force-dynamic";

interface HeartbeatBody {
  spool_depth?: number;
  agent_version?: string;
  hostname?: string;
  os_version?: string;
  checkpoints?: Array<{
    source_channel: string;
    epoch?: number;
    last_source_event_id: string;
  }>;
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

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(getClientKey(request, "agent-heartbeat"), 60, 60_000);
  if (!limit.allowed) {
    return apiError(429, "RATE_LIMITED", `Too many heartbeat requests. Retry after ${limit.retryAfterSec}s.`);
  }

  if (!isSupabaseServerConfigured()) {
    return apiError(503, "BACKEND_UNCONFIGURED", "Supabase platform backend is not configured");
  }

  const rawKey = extractAgentBearer(request);
  if (!rawKey) {
    emitMetric("aegis.agent.heartbeat", 1, { outcome: "unauthenticated" });
    return apiError(401, "INVALID_AGENT_CREDENTIAL", "Valid Bearer agent credential is required");
  }

  const parsed = await parseJsonBody<HeartbeatBody>(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;

  const spoolDepth =
    typeof parsed.data.spool_depth === "number" && Number.isFinite(parsed.data.spool_depth)
      ? Math.max(0, Math.min(1_000_000, Math.round(parsed.data.spool_depth)))
      : 0;
  const agentVersion =
    typeof parsed.data.agent_version === "string" ? parsed.data.agent_version.trim().slice(0, 64) : null;
  const osVersion =
    typeof parsed.data.os_version === "string" ? parsed.data.os_version.trim().slice(0, 128) : null;

  let hostname: string | null = null;
  if (typeof parsed.data.hostname === "string" && parsed.data.hostname.trim()) {
    const hostErr = validateHostname(parsed.data.hostname);
    if (hostErr) return apiError(400, "INVALID_INPUT", hostErr, "hostname");
    hostname = parsed.data.hostname.trim();
  }

  const checkpoints = Array.isArray(parsed.data.checkpoints)
    ? parsed.data.checkpoints.slice(0, 32).map((cp) => ({
        source_channel: String(cp?.source_channel ?? "").slice(0, 128),
        epoch: typeof cp?.epoch === "number" && Number.isInteger(cp.epoch) ? cp.epoch : 0,
        last_source_event_id: String(cp?.last_source_event_id ?? "").slice(0, 256)
      }))
    : [];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("aegis_record_agent_heartbeat", {
    p_secret_hash: hashTokenSha256(rawKey),
    p_spool_depth: spoolDepth,
    p_agent_version: agentVersion,
    p_hostname: hostname,
    p_os_version: osVersion,
    p_checkpoints: checkpoints
  });

  if (error) {
    const msg = error.message || "";
    if (msg.includes("AGENT_REVOKED")) {
      emitMetric("aegis.agent.heartbeat", 1, { outcome: "revoked" });
      return apiError(401, "AGENT_REVOKED", "Agent credential has been revoked");
    }
    if (msg.includes("AGENT_CREDENTIAL_EXPIRED")) {
      emitMetric("aegis.agent.heartbeat", 1, { outcome: "expired" });
      return apiError(401, "AGENT_CREDENTIAL_EXPIRED", "Agent credential has expired");
    }
    if (msg.includes("INVALID_AGENT_CREDENTIAL")) {
      emitMetric("aegis.agent.heartbeat", 1, { outcome: "invalid" });
      return apiError(401, "INVALID_AGENT_CREDENTIAL", "Agent credential is invalid");
    }
    emitMetric("aegis.agent.heartbeat", 1, { outcome: "error" });
    return apiError(500, "HEARTBEAT_FAILED", "Failed to record agent heartbeat");
  }

  emitMetric("aegis.agent.heartbeat", 1, { outcome: "allow" });
  return apiJson(data);
}
