import type { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  emitMetric,
  enforceCsrf,
  parseJsonBody,
  recordAudit,
  requirePermission
} from "@/lib/security/apiHelpers";
import { computeTokenStatus } from "@/lib/security/rbac";
import { generateEnrollmentToken } from "@/lib/security/tokens";

export const dynamic = "force-dynamic";

interface TokenRow {
  id: string;
  token_prefix: string;
  label: string;
  created_by: string | null;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  used_by_agent_id: string | null;
  revoked_at: string | null;
  revocation_reason: string | null;
}

export async function GET() {
  const auth = await requirePermission("agents:enroll", {
    action: "agent.tokens_list",
    resourceType: "enrollment_token",
    resourceId: "*"
  });
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("agent_enrollment_tokens")
    .select("id, token_prefix, label, created_by, created_at, expires_at, used_at, used_by_agent_id, revoked_at, revocation_reason")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return apiError(500, "TOKENS_QUERY_FAILED", "Failed to load enrollment tokens");
  }

  const nowMs = Date.now();
  const items = ((data ?? []) as TokenRow[]).map((row) => ({
    ...row,
    status: computeTokenStatus(row, nowMs)
  }));

  return apiJson({
    count: items.length,
    items
  });
}

interface CreateTokenBody {
  label?: string;
  ttl_minutes?: number;
}

export async function POST(request: NextRequest) {
  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requirePermission("agents:enroll", {
    action: "agent.token_issued",
    resourceType: "enrollment_token",
    resourceId: "new"
  });
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody<CreateTokenBody>(request, 4 * 1024);
  if (!parsed.ok) return parsed.response;

  const label = typeof parsed.data.label === "string" ? parsed.data.label.trim() : "";
  if (label.length < 2 || label.length > 80) {
    return apiError(400, "INVALID_INPUT", "label must be between 2 and 80 characters", "label");
  }

  const ttlMinutes =
    typeof parsed.data.ttl_minutes === "number" && Number.isFinite(parsed.data.ttl_minutes)
      ? Math.round(parsed.data.ttl_minutes)
      : 15;
  if (ttlMinutes < 1 || ttlMinutes > 1440) {
    return apiError(
      400,
      "INVALID_INPUT",
      "ttl_minutes must be between 1 and 1440 (24 hours)",
      "ttl_minutes"
    );
  }

  const { rawToken, tokenPrefix, tokenHash } = generateEnrollmentToken();
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();

  const { data, error } = await auth.supabase
    .from("agent_enrollment_tokens")
    .insert({
      token_prefix: tokenPrefix,
      token_hash: tokenHash,
      label,
      created_by: auth.profile.id,
      expires_at: expiresAt
    })
    .select("id, token_prefix, label, created_at, expires_at")
    .single();

  if (error || !data) {
    emitMetric("aegis.agent.token_issued", 1, { outcome: "error" });
    return apiError(500, "TOKEN_CREATE_FAILED", "Failed to issue one-time enrollment token");
  }

  await recordAudit(auth.supabase, "agent.token_issued", "enrollment_token", data.id, "allow", {
    token_prefix: tokenPrefix,
    label,
    ttl_minutes: ttlMinutes,
    expires_at: expiresAt
  });

  emitMetric("aegis.agent.token_issued", 1, { outcome: "allow" });

  return apiJson(
    {
      token: {
        ...data,
        status: "active"
      },
      // Returned ONCE only; database stores only SHA-256 hash.
      one_time_token: rawToken
    },
    201
  );
}
