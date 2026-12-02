import type { NextRequest } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import {
  apiError,
  apiJson,
  checkRateLimit,
  emitMetric,
  enforceCsrf,
  getClientKey,
  parseJsonBody
} from "@/lib/security/apiHelpers";
import type { OperatorProfile } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

interface SignupBody {
  email?: string;
  password?: string;
  username?: string;
  bootstrap_admin?: boolean;
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const limit = checkRateLimit(getClientKey(request, "auth-signup"), 6, 60_000);
  if (!limit.allowed) {
    emitMetric("aegis.auth.signup", 1, { outcome: "rate_limited" });
    return apiError(429, "RATE_LIMITED", `Too many registration attempts. Retry after ${limit.retryAfterSec}s.`);
  }

  if (!isSupabaseServerConfigured()) {
    return apiError(503, "BACKEND_UNCONFIGURED", "Supabase platform backend is not configured");
  }

  const parsed = await parseJsonBody<SignupBody>(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const email = typeof parsed.data.email === "string" ? parsed.data.email.trim().toLowerCase() : "";
  const password = typeof parsed.data.password === "string" ? parsed.data.password : "";
  const username = typeof parsed.data.username === "string" ? parsed.data.username.trim() : null;
  const bootstrapAdmin = Boolean(parsed.data.bootstrap_admin);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return apiError(400, "INVALID_INPUT", "Valid email address is required", "email");
  }
  if (password.length < 10 || password.length > 128) {
    return apiError(400, "WEAK_PASSWORD", "Password must be between 10 and 128 characters", "password");
  }
  if (username && (username.length < 2 || username.length > 32 || !/^[a-zA-Z0-9._-]+$/.test(username))) {
    return apiError(
      400,
      "INVALID_INPUT",
      "Username must be 2-32 ASCII characters (letters, digits, '.', '-', '_')",
      "username"
    );
  }

  const supabase = await createSupabaseServerClient();

  if (bootstrapAdmin) {
    const { data: alreadyInitialized, error: statusErr } = await supabase.rpc("aegis_bootstrap_status");
    if (statusErr) {
      return apiError(500, "BOOTSTRAP_CHECK_FAILED", "Unable to verify initialization state");
    }
    if (alreadyInitialized) {
      emitMetric("aegis.auth.signup", 1, { outcome: "bootstrap_locked" });
      return apiError(403, "BOOTSTRAP_LOCKED", "First-run administrator bootstrap is already completed");
    }
  }

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email,
    password
  });

  if (signUpError || !signUpData.user) {
    emitMetric("aegis.auth.signup", 1, { outcome: "error" });
    return apiError(400, "SIGNUP_FAILED", signUpError?.message || "Unable to register operator account");
  }

  if (!signUpData.session) {
    emitMetric("aegis.auth.signup", 1, { outcome: "pending_confirm" });
    emitMetric("aegis.auth.duration_ms", performance.now() - startedAt, { route: "signup" });
    return apiJson(
      {
        email_confirmation_required: true,
        bootstrap_admin_requested: bootstrapAdmin,
        message: "Account created. Confirm your email address, then sign in to activate your AEGIS role."
      },
      202
    );
  }

  const { data: profileData, error: syncError } = await supabase.rpc("aegis_sync_and_bootstrap_user", {
    p_username: username || null,
    p_request_admin: bootstrapAdmin
  });

  if (syncError) {
    const msg = syncError.message || "";
    if (msg.includes("BOOTSTRAP_LOCKED")) {
      return apiError(403, "BOOTSTRAP_LOCKED", "First-run administrator bootstrap was already claimed");
    }
    return apiError(500, "PROFILE_SYNC_FAILED", "Account created but RBAC provisioning failed");
  }

  const profile = profileData as OperatorProfile;
  emitMetric("aegis.auth.signup", 1, { outcome: "allow" });
  emitMetric("aegis.auth.duration_ms", performance.now() - startedAt, { route: "signup" });

  return apiJson(
    {
      email_confirmation_required: false,
      user: profile
    },
    201
  );
}
