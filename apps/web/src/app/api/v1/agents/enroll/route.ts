import { randomBytes } from "node:crypto";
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
import {
  validateHostname,
  validateIdentifier,
  validateOsFamily
} from "@/lib/security/rbac";
import { generateAgentApiKey, hashTokenSha256 } from "@/lib/security/tokens";

export const dynamic = "force-dynamic";

interface EnrollBody {
  enrollment_token?: string;
  hostname?: string;
  os_family?: string;
  os_version?: string;
  machine_id?: string;
  agent_version?: string;
}

/**
 * One-time token agent enrollment over TLS (US-01 / FR-02 / FR-08).
 * Does not require a user session cookie — authenticates exclusively via single-use,
 * expiring, revocable 192-bit enrollment token stored as SHA-256 hash.
 */
export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  const limit = checkRateLimit(getClientKey(request, "agent-enroll"), 10, 60_000);
  if (!limit.allowed) {
    emitMetric("aegis.agent.enroll", 1, { outcome: "rate_limited" });
    return apiError(429, "RATE_LIMITED", `Too many enrollment attempts. Retry after ${limit.retryAfterSec}s.`);
  }

  if (!isSupabaseServerConfigured()) {
    return apiError(503, "BACKEND_UNCONFIGURED", "Supabase platform backend is not configured");
  }

  const parsed = await parseJsonBody<EnrollBody>(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;

  const rawToken = typeof parsed.data.enrollment_token === "string" ? parsed.data.enrollment_token.trim() : "";
  const hostname = typeof parsed.data.hostname === "string" ? parsed.data.hostname.trim() : "";
  const osFamily = typeof parsed.data.os_family === "string" ? parsed.data.os_family.trim().toLowerCase() : "";
  const osVersion = typeof parsed.data.os_version === "string" ? parsed.data.os_version.trim().slice(0, 128) : "";
  const machineId = typeof parsed.data.machine_id === "string" ? parsed.data.machine_id.trim() : "";
  const agentVersion = typeof parsed.data.agent_version === "string" ? parsed.data.agent_version.trim().slice(0, 64) : "0.2.0-m2";

  if (!rawToken || !rawToken.startsWith("aegis_enr_") || rawToken.length < 24 || rawToken.length > 128) {
    emitMetric("aegis.agent.enroll", 1, { outcome: "invalid_format" });
    return apiError(401, "INVALID_TOKEN", "Valid one-time enrollment token is required", "enrollment_token");
  }

  const hostErr = validateHostname(hostname);
  if (hostErr) return apiError(400, "INVALID_INPUT", hostErr, "hostname");

  const osErr = validateOsFamily(osFamily);
  if (osErr) return apiError(400, "INVALID_INPUT", osErr, "os_family");

  const idErr = validateIdentifier("machine_id", machineId);
  if (idErr) return apiError(400, "INVALID_INPUT", idErr, "machine_id");

  const tokenHash = hashTokenSha256(rawToken);
  const certFingerprint = `sha256:${randomBytes(32).toString("hex")}`;
  const { rawKey: agentApiKey, keyHash: agentKeyHash } = generateAgentApiKey();

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("aegis_redeem_enrollment_token_v2", {
    p_token_hash: tokenHash,
    p_hostname: hostname,
    p_os_family: osFamily,
    p_os_version: osVersion,
    p_machine_id: machineId,
    p_agent_version: agentVersion,
    p_cert_fingerprint: certFingerprint,
    p_credential_secret_hash: agentKeyHash
  });

  if (error) {
    const msg = error.message || "";
    if (msg.includes("TOKEN_REVOKED")) {
      emitMetric("aegis.agent.enroll", 1, { outcome: "revoked" });
      return apiError(401, "TOKEN_REVOKED", "Enrollment token has been revoked");
    }
    if (msg.includes("TOKEN_ALREADY_USED")) {
      emitMetric("aegis.agent.enroll", 1, { outcome: "replayed" });
      return apiError(409, "TOKEN_ALREADY_USED", "One-time enrollment token has already been redeemed");
    }
    if (msg.includes("TOKEN_EXPIRED")) {
      emitMetric("aegis.agent.enroll", 1, { outcome: "expired" });
      return apiError(401, "TOKEN_EXPIRED", "Enrollment token has expired");
    }
    if (msg.includes("INVALID_TOKEN")) {
      emitMetric("aegis.agent.enroll", 1, { outcome: "invalid" });
      return apiError(401, "INVALID_TOKEN", "Enrollment token is invalid");
    }
    emitMetric("aegis.agent.enroll", 1, { outcome: "error" });
    return apiError(500, "ENROLLMENT_FAILED", "Agent enrollment failed");
  }

  emitMetric("aegis.agent.enroll", 1, { outcome: "allow" });
  emitMetric("aegis.agent.duration_ms", performance.now() - startedAt, { route: "enroll" });

  return apiJson(
    {
      ...(data as Record<string, unknown>),
      // Displayed ONCE to the enrolling endpoint agent; only SHA-256 hash is stored server-side.
      agent_api_key: agentApiKey
    },
    201
  );
}
