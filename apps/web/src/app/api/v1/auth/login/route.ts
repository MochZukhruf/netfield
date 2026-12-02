import type { NextRequest } from "next/server";
import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import {
  apiError,
  apiJson,
  checkRateLimit,
  emitMetric,
  enforceCsrf,
  getClientKey,
  parseJsonBody,
  recordAudit
} from "@/lib/security/apiHelpers";
import type { OperatorProfile } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

interface LoginBody {
  email?: string;
  password?: string;
  username?: string;
  bootstrap_admin?: boolean;
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const limit = checkRateLimit(getClientKey(request, "auth-login"), 12, 60_000);
  if (!limit.allowed) {
    emitMetric("aegis.auth.login", 1, { outcome: "rate_limited" });
    return apiError(429, "RATE_LIMITED", `Too many login attempts. Retry after ${limit.retryAfterSec}s.`);
  }

  if (!isSupabaseServerConfigured()) {
    return apiError(503, "BACKEND_UNCONFIGURED", "Supabase platform backend is not configured");
  }

  const parsed = await parseJsonBody<LoginBody>(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const email = typeof parsed.data.email === "string" ? parsed.data.email.trim().toLowerCase() : "";
  const password = typeof parsed.data.password === "string" ? parsed.data.password : "";
  const username = typeof parsed.data.username === "string" ? parsed.data.username.trim() : null;
  const bootstrapAdmin = Boolean(parsed.data.bootstrap_admin);

  if (!email || !email.includes("@") || email.length > 254) {
    return apiError(400, "INVALID_INPUT", "Valid email address is required", "email");
  }
  if (!password || password.length > 256) {
    return apiError(400, "INVALID_INPUT", "Password is required", "password");
  }

  const supabase = await createSupabaseServerClient();
  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (signInError || !signInData.user) {
    emitMetric("aegis.auth.login", 1, { outcome: "deny" });
    emitMetric("aegis.auth.duration_ms", performance.now() - startedAt, { route: "login" });
    return apiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  const { data: profileData, error: syncError } = await supabase.rpc("aegis_sync_and_bootstrap_user", {
    p_username: username || null,
    p_request_admin: bootstrapAdmin
  });

  if (syncError) {
    const msg = syncError.message || "";
    if (msg.includes("ACCOUNT_DISABLED")) {
      await supabase.auth.signOut();
      emitMetric("aegis.auth.login", 1, { outcome: "disabled" });
      return apiError(403, "ACCOUNT_DISABLED", "Operator account has been deactivated");
    }
    if (msg.includes("BOOTSTRAP_LOCKED")) {
      // Retry plain login sync without admin elevation only if user already has a profile;
      // otherwise reject the unauthorized admin bootstrap claim cleanly.
      await supabase.auth.signOut();
      emitMetric("aegis.auth.login", 1, { outcome: "bootstrap_locked" });
      return apiError(403, "BOOTSTRAP_LOCKED", "An active administrator already exists");
    }
    emitMetric("aegis.auth.login", 1, { outcome: "error" });
    return apiError(500, "PROFILE_SYNC_FAILED", "Failed to synchronize operator RBAC profile");
  }

  const profile = profileData as OperatorProfile;
  await recordAudit(supabase, "auth.login", "session", profile.id, "allow", {
    roles: profile.roles
  });

  emitMetric("aegis.auth.login", 1, { outcome: "allow" });
  emitMetric("aegis.auth.duration_ms", performance.now() - startedAt, { route: "login" });

  return apiJson({ user: profile });
}
