export const AEGIS_ROLES = [
  "administrator",
  "analyst",
  "investigator",
  "viewer"
] as const;

export type AegisRole = (typeof AEGIS_ROLES)[number];

export const AEGIS_PERMISSIONS = [
  "events:read",
  "events:read_raw",
  "rules:read",
  "rules:write",
  "findings:triage",
  "cases:write",
  "assets:read",
  "assets:write",
  "agents:enroll",
  "users:read",
  "users:manage",
  "response:approve",
  "audit:read"
] as const;

export type AegisPermission = (typeof AEGIS_PERMISSIONS)[number];

/**
 * Authoritative baseline role-permission matrix matching PostgreSQL seed in migration 0002.
 * Note: `response:approve` is NEVER implicitly granted to any role; it requires an explicit
 * per-user grant in `user_permissions` (AEGIS-SPEC-v0.1 Section 1 & SEC-03).
 */
export const BASELINE_ROLE_PERMISSIONS: Readonly<Record<AegisRole, readonly AegisPermission[]>> = {
  administrator: [
    "agents:enroll",
    "assets:read",
    "assets:write",
    "audit:read",
    "cases:write",
    "events:read",
    "events:read_raw",
    "findings:triage",
    "rules:read",
    "rules:write",
    "users:manage",
    "users:read"
  ],
  analyst: [
    "assets:read",
    "cases:write",
    "events:read",
    "findings:triage",
    "rules:read"
  ],
  investigator: [
    "assets:read",
    "audit:read",
    "cases:write",
    "events:read",
    "events:read_raw",
    "findings:triage",
    "rules:read"
  ],
  viewer: [
    "assets:read",
    "events:read",
    "rules:read"
  ]
};

export interface OperatorProfile {
  id: string;
  username: string;
  email: string;
  is_active: boolean;
  roles: AegisRole[];
  permissions: AegisPermission[];
  explicit_permissions: AegisPermission[];
  created_at?: string;
  updated_at?: string;
}

export function isValidRole(role: string): role is AegisRole {
  return (AEGIS_ROLES as readonly string[]).includes(role);
}

/**
 * Server-side deny-by-default authorization predicate (SEC-03).
 */
export function hasPermission(
  profile: OperatorProfile | null | undefined,
  permission: AegisPermission
): boolean {
  if (!profile || !profile.is_active) {
    return false;
  }
  return profile.permissions.includes(permission);
}

export function hasAllPermissions(
  profile: OperatorProfile | null | undefined,
  permissions: readonly AegisPermission[]
): boolean {
  return permissions.every((perm) => hasPermission(profile, perm));
}

export function isResponseApprover(profile: OperatorProfile | null | undefined): boolean {
  return hasPermission(profile, "response:approve");
}

export type AssetFreshness = "online" | "stale" | "offline" | "unknown";

export const ASSET_ONLINE_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes
export const ASSET_STALE_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Computes deterministic endpoint freshness from last_seen timestamp (FR-08).
 */
export function computeAssetFreshness(
  lastSeenIso: string | null | undefined,
  nowMs: number = Date.now()
): AssetFreshness {
  if (!lastSeenIso) return "unknown";
  const parsed = Date.parse(lastSeenIso);
  if (Number.isNaN(parsed)) return "unknown";
  const ageMs = nowMs - parsed;
  if (ageMs <= ASSET_ONLINE_THRESHOLD_MS) return "online";
  if (ageMs <= ASSET_STALE_THRESHOLD_MS) return "stale";
  return "offline";
}

export type EnrollmentTokenStatus = "active" | "used" | "revoked" | "expired";

export interface EnrollmentTokenLike {
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
}

export function computeTokenStatus(
  token: EnrollmentTokenLike,
  nowMs: number = Date.now()
): EnrollmentTokenStatus {
  if (token.revoked_at) return "revoked";
  if (token.used_at) return "used";
  const exp = Date.parse(token.expires_at);
  if (Number.isNaN(exp) || exp <= nowMs) return "expired";
  return "active";
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOSTNAME_REGEX = /^[a-zA-Z0-9._-]{1,253}$/;
const IDENTIFIER_TYPES = ["machine_id", "serial", "mac", "agent_uuid", "bios_uuid"] as const;
const OS_FAMILIES = ["windows", "linux", "macos", "other"] as const;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function validateHostname(hostname: string): string | null {
  const trimmed = hostname.trim();
  if (!trimmed || !HOSTNAME_REGEX.test(trimmed)) {
    return "hostname must be 1-253 ASCII characters (letters, digits, '.', '-', '_')";
  }
  return null;
}

export function validateOsFamily(osFamily: string): string | null {
  const normalized = osFamily.trim().toLowerCase();
  if (!(OS_FAMILIES as readonly string[]).includes(normalized)) {
    return `os_family must be one of: ${OS_FAMILIES.join(", ")}`;
  }
  return null;
}

export function validateIdentifier(idType: string, idValue: string): string | null {
  const normalizedType = idType.trim().toLowerCase();
  if (!(IDENTIFIER_TYPES as readonly string[]).includes(normalizedType)) {
    return `identifier_type must be one of: ${IDENTIFIER_TYPES.join(", ")}`;
  }
  const trimmed = idValue.trim();
  if (trimmed.length < 3 || trimmed.length > 128) {
    return "identifier_value must be between 3 and 128 characters";
  }
  if (/[\r\n\t]/.test(trimmed)) {
    return "identifier_value must not contain control characters";
  }
  return null;
}

/**
 * Same-origin CSRF verification for cookie-authenticated state-changing endpoints (SEC-02).
 */
export function validateSameOrigin(headers: Headers): { ok: boolean; reason?: string } {
  const origin = headers.get("origin");
  if (!origin) {
    // Allow same-origin non-browser clients (e.g. curl with no Origin header) ONLY when Sec-Fetch-Site isn't cross-site
    const fetchSite = headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
      return { ok: false, reason: `cross-site fetch rejected (${fetchSite})` };
    }
    return { ok: true };
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return { ok: false, reason: "malformed Origin header" };
  }

  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  const host = headers.get("host")?.trim().toLowerCase();
  const expectedHost = forwardedHost || host;

  if (!expectedHost || originHost !== expectedHost) {
    return { ok: false, reason: "Origin header does not match request host" };
  }
  return { ok: true };
}
