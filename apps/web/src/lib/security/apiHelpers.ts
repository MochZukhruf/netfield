import { metric } from "@vercel/functions";
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import {
  hasPermission,
  validateSameOrigin,
  type AegisPermission,
  type OperatorProfile
} from "./rbac";

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    field?: string;
  };
}

const SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, private",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin"
};

export function apiJson(payload: unknown, status: number = 200): NextResponse {
  return NextResponse.json(payload, {
    status,
    headers: SECURITY_HEADERS
  });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  field?: string
): NextResponse<ApiErrorPayload> {
  return NextResponse.json(
    {
      error: field ? { code, message, field } : { code, message }
    },
    {
      status,
      headers: SECURITY_HEADERS
    }
  );
}

export function emitMetric(name: string, value: number, tags?: Record<string, string>): void {
  try {
    metric(name, value, tags);
  } catch {
    // Safe no-op outside supported runtime
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

/**
 * Lightweight per-instance brute-force rate limiter (SEC-02).
 * Protects login, signup, and agent token redemption endpoints against rapid abuse.
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  nowMs: number = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    rateBuckets.set(key, { count: 1, resetAt: nowMs + windowMs });
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt <= nowMs) rateBuckets.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000))
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function getClientKey(request: NextRequest, scope: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return `${scope}:${forwarded || realIp || "local"}`;
}

export function enforceCsrf(request: NextRequest): NextResponse<ApiErrorPayload> | null {
  const verdict = validateSameOrigin(request.headers);
  if (!verdict.ok) {
    return apiError(403, "CSRF_REJECTED", verdict.reason ?? "Cross-origin state mutation denied");
  }
  return null;
}

export type AuthResult =
  | {
      ok: true;
      supabase: SupabaseClient;
      user: User;
      profile: OperatorProfile;
    }
  | {
      ok: false;
      response: NextResponse<ApiErrorPayload>;
    };

/**
 * Fail-closed server-side session verification (SEC-02, SEC-03).
 * Always calls `supabase.auth.getUser()` against the Auth server — never trusts unverified cookies.
 */
export async function authenticateRequest(): Promise<AuthResult> {
  if (!isSupabaseServerConfigured()) {
    return {
      ok: false,
      response: apiError(503, "BACKEND_UNCONFIGURED", "Supabase platform backend is not configured")
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      response: apiError(401, "UNAUTHENTICATED", "Authentication is required (fail-closed default)")
    };
  }

  const { data: profileData, error: profileError } = await supabase.rpc("aegis_get_my_profile");
  if (profileError) {
    return {
      ok: false,
      response: apiError(500, "PROFILE_LOOKUP_FAILED", "Failed to load operator security profile")
    };
  }

  const profile = profileData as OperatorProfile | null;
  if (!profile) {
    return {
      ok: false,
      response: apiError(403, "PROFILE_NOT_PROVISIONED", "Operator profile has not been provisioned")
    };
  }

  if (!profile.is_active) {
    return {
      ok: false,
      response: apiError(403, "ACCOUNT_DISABLED", "Operator account has been deactivated")
    };
  }

  return { ok: true, supabase, user, profile };
}

export interface AuditContext {
  action: string;
  resourceType: string;
  resourceId: string;
}

/**
 * Enforces explicit RBAC permission and automatically records denied attempts into `audit_entries`.
 */
export async function requirePermission(
  permission: AegisPermission,
  auditContext: AuditContext
): Promise<AuthResult> {
  const auth = await authenticateRequest();
  if (!auth.ok) return auth;

  if (!hasPermission(auth.profile, permission)) {
    await auth.supabase.rpc("aegis_record_audit", {
      p_action: auditContext.action,
      p_resource_type: auditContext.resourceType,
      p_resource_id: auditContext.resourceId,
      p_outcome: "deny",
      p_details: {
        required_permission: permission,
        roles: auth.profile.roles
      }
    });
    emitMetric("aegis.rbac.denied", 1, { permission });
    return {
      ok: false,
      response: apiError(
        403,
        "FORBIDDEN",
        `Permission '${permission}' is required for this operation`
      )
    };
  }

  return auth;
}

export async function recordAudit(
  supabase: SupabaseClient,
  action: string,
  resourceType: string,
  resourceId: string,
  outcome: "allow" | "deny" | "error",
  details: Record<string, unknown> = {}
): Promise<void> {
  await supabase.rpc("aegis_record_audit", {
    p_action: action,
    p_resource_type: resourceType,
    p_resource_id: resourceId,
    p_outcome: outcome,
    p_details: details
  });
}

export async function parseJsonBody<T>(
  request: NextRequest,
  maxBytes: number = 64 * 1024
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse<ApiErrorPayload> }> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBytes) {
    return {
      ok: false,
      response: apiError(413, "PAYLOAD_TOO_LARGE", `Request body exceeds ${maxBytes} bytes`)
    };
  }
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > maxBytes) {
      return {
        ok: false,
        response: apiError(413, "PAYLOAD_TOO_LARGE", `Request body exceeds ${maxBytes} bytes`)
      };
    }
    const parsed = JSON.parse(raw) as T;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: apiError(400, "MALFORMED_JSON", "Request body must be a JSON object")
      };
    }
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      response: apiError(400, "MALFORMED_JSON", "Request body must be valid JSON")
    };
  }
}
