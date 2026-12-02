import { describe, expect, it } from "vitest";
import {
  AEGIS_PERMISSIONS,
  AEGIS_ROLES,
  BASELINE_ROLE_PERMISSIONS,
  computeAssetFreshness,
  computeTokenStatus,
  hasPermission,
  isResponseApprover,
  validateHostname,
  validateIdentifier,
  validateOsFamily,
  validateSameOrigin,
  type AegisPermission,
  type AegisRole,
  type OperatorProfile
} from "@/lib/security/rbac";
import { generateEnrollmentToken, hashTokenSha256 } from "@/lib/security/tokens";
import { checkRateLimit } from "@/lib/security/apiHelpers";

function makeProfile(
  role: AegisRole,
  options: { isActive?: boolean; explicitPermissions?: AegisPermission[] } = {}
): OperatorProfile {
  const explicit = options.explicitPermissions ?? [];
  const merged = Array.from(new Set([...BASELINE_ROLE_PERMISSIONS[role], ...explicit]));
  return {
    id: `00000000-0000-4000-8000-000000000001`,
    username: `test-${role}`,
    email: `${role}@lab.local`,
    is_active: options.isActive ?? true,
    roles: [role],
    permissions: merged,
    explicit_permissions: explicit
  };
}

describe("M2 RBAC Role Matrix Negative Tests (FR-01 / SEC-03)", () => {
  it("denies all permissions to anonymous (null) and deactivated accounts", () => {
    const disabledAdmin = makeProfile("administrator", { isActive: false });
    for (const perm of AEGIS_PERMISSIONS) {
      expect(hasPermission(null, perm)).toBe(false);
      expect(hasPermission(undefined, perm)).toBe(false);
      expect(hasPermission(disabledAdmin, perm)).toBe(false);
    }
  });

  it("blocks viewer from all mutations and restricted raw/audit/user reads", () => {
    const viewer = makeProfile("viewer");
    const allowed: AegisPermission[] = ["events:read", "rules:read", "assets:read"];
    const denied: AegisPermission[] = [
      "events:read_raw",
      "rules:write",
      "findings:triage",
      "cases:write",
      "assets:write",
      "agents:enroll",
      "users:read",
      "users:manage",
      "response:approve",
      "audit:read"
    ];

    for (const perm of allowed) {
      expect(hasPermission(viewer, perm)).toBe(true);
    }
    for (const perm of denied) {
      expect(hasPermission(viewer, perm)).toBe(false);
    }
  });

  it("blocks analyst from raw logs, rule mutations, enrollment, user admin, audit, and response approval", () => {
    const analyst = makeProfile("analyst");
    expect(hasPermission(analyst, "events:read")).toBe(true);
    expect(hasPermission(analyst, "findings:triage")).toBe(true);
    expect(hasPermission(analyst, "cases:write")).toBe(true);

    expect(hasPermission(analyst, "events:read_raw")).toBe(false);
    expect(hasPermission(analyst, "rules:write")).toBe(false);
    expect(hasPermission(analyst, "assets:write")).toBe(false);
    expect(hasPermission(analyst, "agents:enroll")).toBe(false);
    expect(hasPermission(analyst, "users:manage")).toBe(false);
    expect(hasPermission(analyst, "audit:read")).toBe(false);
    expect(isResponseApprover(analyst)).toBe(false);
  });

  it("grants investigator raw logs and audit read while denying rule writes, enrollment, and user management", () => {
    const investigator = makeProfile("investigator");
    expect(hasPermission(investigator, "events:read_raw")).toBe(true);
    expect(hasPermission(investigator, "audit:read")).toBe(true);
    expect(hasPermission(investigator, "cases:write")).toBe(true);

    expect(hasPermission(investigator, "rules:write")).toBe(false);
    expect(hasPermission(investigator, "assets:write")).toBe(false);
    expect(hasPermission(investigator, "agents:enroll")).toBe(false);
    expect(hasPermission(investigator, "users:manage")).toBe(false);
    expect(isResponseApprover(investigator)).toBe(false);
  });

  it("never grants response:approve implicitly to any role — requires explicit per-user grant", () => {
    for (const role of AEGIS_ROLES) {
      const profile = makeProfile(role);
      expect(isResponseApprover(profile)).toBe(false);
    }
    const explicitApprover = makeProfile("analyst", {
      explicitPermissions: ["response:approve"]
    });
    expect(isResponseApprover(explicitApprover)).toBe(true);
    expect(hasPermission(explicitApprover, "users:manage")).toBe(false);
  });
});

describe("M2 CSRF, Rate-Limit, Token Lifecycle & Asset Freshness (SEC-02 / SEC-04 / FR-08 / US-01)", () => {
  it("rejects cross-origin state mutations and accepts same-origin requests", () => {
    const evilHeaders = new Headers({
      host: "netfield-rose.vercel.app",
      origin: "https://attacker.example"
    });
    expect(validateSameOrigin(evilHeaders).ok).toBe(false);

    const crossSiteFetch = new Headers({
      host: "netfield-rose.vercel.app",
      "sec-fetch-site": "cross-site"
    });
    expect(validateSameOrigin(crossSiteFetch).ok).toBe(false);

    const validHeaders = new Headers({
      host: "netfield-rose.vercel.app",
      origin: "https://netfield-rose.vercel.app"
    });
    expect(validateSameOrigin(validHeaders).ok).toBe(true);
  });

  it("generates hashed one-time enrollment tokens and computes deterministic token statuses", () => {
    const t1 = generateEnrollmentToken();
    const t2 = generateEnrollmentToken();

    expect(t1.rawToken.startsWith("aegis_enr_")).toBe(true);
    expect(t1.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(t1.tokenHash).toBe(hashTokenSha256(t1.rawToken));
    expect(t1.rawToken).not.toBe(t2.rawToken);
    expect(t1.tokenHash).not.toBe(t2.tokenHash);

    const now = Date.parse("2026-12-02T12:00:00Z");
    expect(
      computeTokenStatus({ expires_at: "2026-12-02T12:15:00Z", used_at: null, revoked_at: null }, now)
    ).toBe("active");
    expect(
      computeTokenStatus({ expires_at: "2026-12-02T11:59:00Z", used_at: null, revoked_at: null }, now)
    ).toBe("expired");
    expect(
      computeTokenStatus(
        { expires_at: "2026-12-02T12:15:00Z", used_at: "2026-12-02T11:55:00Z", revoked_at: null },
        now
      )
    ).toBe("used");
    expect(
      computeTokenStatus(
        { expires_at: "2026-12-02T12:15:00Z", used_at: null, revoked_at: "2026-12-02T11:50:00Z" },
        now
      )
    ).toBe("revoked");
  });

  it("computes clear online/stale/offline/unknown freshness bands for assets", () => {
    const now = Date.parse("2026-12-02T12:00:00Z");
    expect(computeAssetFreshness("2026-12-02T11:59:00Z", now)).toBe("online");
    expect(computeAssetFreshness("2026-12-02T11:50:00Z", now)).toBe("stale");
    expect(computeAssetFreshness("2026-12-02T11:30:00Z", now)).toBe("offline");
    expect(computeAssetFreshness(null, now)).toBe("unknown");
    expect(computeAssetFreshness("not-a-timestamp", now)).toBe("unknown");
  });

  it("validates asset hostnames, OS families, and identifiers strictly (SEC-04)", () => {
    expect(validateHostname("win-lab-01.corp.local")).toBeNull();
    expect(validateHostname("<script>alert(1)</script>")).not.toBeNull();
    expect(validateHostname("host; DROP TABLE assets;--")).not.toBeNull();

    expect(validateOsFamily("windows")).toBeNull();
    expect(validateOsFamily("linux")).toBeNull();
    expect(validateOsFamily("solaris")).not.toBeNull();

    expect(validateIdentifier("machine_id", "lab-win11-guid-001")).toBeNull();
    expect(validateIdentifier("machine_id", "ab")).not.toBeNull();
    expect(validateIdentifier("unknown_type", "lab-win11-guid-001")).not.toBeNull();
  });

  it("enforces bounded brute-force rate limits per key", () => {
    const key = `test-rate-${Date.now()}`;
    const t0 = 1_700_000_000_000;
    expect(checkRateLimit(key, 2, 60_000, t0).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, t0 + 1000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, t0 + 2000).allowed).toBe(false);
    expect(checkRateLimit(key, 2, 60_000, t0 + 61_000).allowed).toBe(true);
  });
});
