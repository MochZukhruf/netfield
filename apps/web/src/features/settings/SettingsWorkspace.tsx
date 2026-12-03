"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthGatePanel } from "@/components/security/AuthGatePanel";
import { useAuth } from "@/components/security/AuthProvider";
import { FlatWorkspace } from "@/components/spatial/FlatWorkspace";
import { MotionSettings } from "@/components/spatial/MotionSettings";
import { AEGIS_ROLES, type AegisRole } from "@/lib/security/rbac";

interface HealthPayload {
  status: string;
  version: string;
  runtime: string;
  db_connected: boolean;
  bootstrap_required: boolean;
  timestamp_utc: string;
}

interface DirectoryUser {
  id: string;
  username: string;
  email: string;
  is_active: boolean;
  roles: string[];
  response_approver: boolean;
}

interface EnrollmentTokenItem {
  id: string;
  token_prefix: string;
  label: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
  status: "active" | "used" | "revoked" | "expired";
}

interface AuditEntryItem {
  id: number;
  occurred_at: string;
  actor_type: string;
  actor_id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  outcome: "allow" | "deny" | "error";
  details: Record<string, unknown>;
}

export function SettingsWorkspace() {
  const { user, loading: authLoading, refresh, logout, hasPermission } = useAuth();
  const [health, setHealth] = useState<HealthPayload | null>(null);

  // Enrollment tokens state
  const [tokens, setTokens] = useState<EnrollmentTokenItem[]>([]);
  const [tokenLabel, setTokenLabel] = useState("win-lab-01");
  const [tokenTtl, setTokenTtl] = useState(15);
  const [issuedRawToken, setIssuedRawToken] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);

  // Users & RBAC state
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [draftAccess, setDraftAccess] = useState<
    Record<string, { role: AegisRole; is_active: boolean; response_approver: boolean }>
  >({});
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  // Audit viewer state
  const [auditEntries, setAuditEntries] = useState<AuditEntryItem[]>([]);
  const [auditOutcome, setAuditOutcome] = useState<string>("all");
  const [auditCursor, setAuditCursor] = useState<string | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);

  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // SIEM Retention policy state (NFR-08)
  const [retentionDays, setRetentionDays] = useState(7);
  const [retentionBusy, setRetentionBusy] = useState(false);
  const [retentionReport, setRetentionReport] = useState<string | null>(null);

  const canEnroll = hasPermission("agents:enroll");
  const canReadUsers = hasPermission("users:read");
  const canManageUsers = hasPermission("users:manage");
  const canReadAudit = hasPermission("audit:read");

  useEffect(() => {
    fetch("/api/v1/health", { cache: "no-store" })
      .then((res) => res.json() as Promise<HealthPayload>)
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  const loadTokens = useCallback(async () => {
    if (!user || !canEnroll) return;
    const res = await fetch("/api/v1/agents/enrollment-tokens", {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (res.ok) {
      const body = (await res.json()) as { items?: EnrollmentTokenItem[] };
      setTokens(body.items ?? []);
    }
  }, [user, canEnroll]);

  const loadUsers = useCallback(async () => {
    if (!user || !canReadUsers) return;
    const res = await fetch("/api/v1/users", {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (res.ok) {
      const body = (await res.json()) as { items?: DirectoryUser[] };
      const list = body.items ?? [];
      setUsers(list);
      const nextDraft: Record<
        string,
        { role: AegisRole; is_active: boolean; response_approver: boolean }
      > = {};
      for (const item of list) {
        const primaryRole = (item.roles[0] as AegisRole | undefined) ?? "viewer";
        nextDraft[item.id] = {
          role: primaryRole,
          is_active: item.is_active,
          response_approver: item.response_approver
        };
      }
      setDraftAccess(nextDraft);
    }
  }, [user, canReadUsers]);

  const loadAudit = useCallback(
    async (cursor?: string | null, append: boolean = false) => {
      if (!user || !canReadAudit) return;
      setAuditLoading(true);
      try {
        const params = new URLSearchParams({ limit: "25" });
        if (auditOutcome !== "all") params.set("outcome", auditOutcome);
        if (cursor) params.set("cursor", cursor);
        const res = await fetch(`/api/v1/audit?${params.toString()}`, {
          credentials: "same-origin",
          cache: "no-store"
        });
        if (res.ok) {
          const body = (await res.json()) as {
            items?: AuditEntryItem[];
            next_cursor?: string | null;
          };
          setAuditEntries((prev) => (append ? [...prev, ...(body.items ?? [])] : (body.items ?? [])));
          setAuditCursor(body.next_cursor ?? null);
        }
      } finally {
        setAuditLoading(false);
      }
    },
    [user, canReadAudit, auditOutcome]
  );

  useEffect(() => {
    void loadTokens();
    void loadUsers();
  }, [loadTokens, loadUsers]);

  useEffect(() => {
    void loadAudit(null, false);
  }, [loadAudit]);

  const handleIssueToken = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTokenBusy(true);
    setErrorNotice(null);
    setStatusNotice(null);
    setIssuedRawToken(null);
    try {
      const res = await fetch("/api/v1/agents/enrollment-tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          label: tokenLabel,
          ttl_minutes: tokenTtl
        })
      });
      const body = (await res.json()) as {
        one_time_token?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorNotice(body.error?.message ?? `Token issuance failed (${res.status})`);
        return;
      }
      setIssuedRawToken(body.one_time_token ?? null);
      setStatusNotice("One-time enrollment token issued. Copy it now — it will not be shown again.");
      await Promise.all([loadTokens(), loadAudit(null, false)]);
    } finally {
      setTokenBusy(false);
    }
  };

  const handleRevokeToken = async (tokenId: string) => {
    setErrorNotice(null);
    setStatusNotice(null);
    const res = await fetch(
      `/api/v1/agents/enrollment-tokens/${tokenId}?reason=${encodeURIComponent("Revoked from Settings console")}`,
      {
        method: "DELETE",
        credentials: "same-origin"
      }
    );
    const body = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) {
      setErrorNotice(body.error?.message ?? `Revocation failed (${res.status})`);
      return;
    }
    setStatusNotice(`Revoked enrollment token ${tokenId.slice(0, 8)}…`);
    await Promise.all([loadTokens(), loadAudit(null, false)]);
  };

  const handleSaveUserAccess = async (targetUserId: string) => {
    const draft = draftAccess[targetUserId];
    if (!draft) return;
    setSavingUserId(targetUserId);
    setErrorNotice(null);
    setStatusNotice(null);
    try {
      const res = await fetch(`/api/v1/users/${targetUserId}/roles`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(draft)
      });
      const body = (await res.json()) as { error?: { code?: string; message?: string } };
      if (!res.ok) {
        setErrorNotice(
          body.error?.message
            ? `[${body.error.code ?? res.status}] ${body.error.message}`
            : `Failed to update access (${res.status})`
        );
        return;
      }
      setStatusNotice("Operator RBAC access updated and recorded in append-only audit log.");
      await Promise.all([loadUsers(), refresh(), loadAudit(null, false)]);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleRunRetention = async (dryRun: boolean) => {
    setRetentionBusy(true);
    setErrorNotice(null);
    setRetentionReport(null);
    try {
      const res = await fetch("/api/v1/events/retention", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          retention_days: retentionDays,
          dry_run: dryRun
        })
      });
      const body = (await res.json()) as {
        dry_run?: boolean;
        retention_days?: number;
        eligible_raw?: number;
        held_excluded?: number;
        purged_raw?: number;
        purged_normalized?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorNotice(body.error?.message ?? `Retention request failed (${res.status})`);
        return;
      }
      setRetentionReport(
        body.dry_run
          ? `Dry-run (${body.retention_days}d): ${body.eligible_raw ?? 0} raw events eligible for purge · ${body.held_excluded ?? 0} case-held events excluded.`
          : `Purge complete (${body.retention_days}d): purged ${body.purged_raw ?? 0} raw payloads & ${body.purged_normalized ?? 0} normalized rows (${body.held_excluded ?? 0} held excluded).`
      );
      await loadAudit(null, false);
    } finally {
      setRetentionBusy(false);
    }
  };

  const originHint = typeof window !== "undefined" ? window.location.origin : "https://netfield-rose.vercel.app";

  return (
    <FlatWorkspace ariaLabel="Platform, RBAC, agent enrollment, audit, and motion settings">
      {/* Local-only spatial motion controls always accessible even before authentication (UI-05 / UI-13) */}
      <MotionSettings />

      {statusNotice && (
        <div
          role="status"
          className="aegis-panel aegis-mono"
          style={{ padding: 10, borderColor: "var(--aegis-accent)", fontSize: 12 }}
        >
          {statusNotice}
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          className="aegis-panel aegis-mono"
          style={{ padding: 10, borderColor: "#d94b4b", fontSize: 12 }}
        >
          {errorNotice}
        </div>
      )}

      {/* Platform Health & Operator Session */}
      <section className="aegis-panel" aria-label="Platform health and session status">
        <div className="aegis-panel-header">
          <h2 className="aegis-panel-title">Platform Core &amp; Operator Session (M2 / FR-01)</h2>
          <span className="aegis-nav-badge">
            {health ? `DB: ${health.db_connected ? "CONNECTED" : "DEGRADED"} · ${health.version}` : "CHECKING..."}
          </span>
        </div>

        <div className="aegis-panel-body" style={{ display: "grid", gap: 10 }}>
          {authLoading ? (
            <div className="aegis-mono" style={{ fontSize: 12 }}>
              Verifying authenticated principal...
            </div>
          ) : user ? (
            <div style={{ display: "grid", gap: 8 }}>
              <div className="aegis-mono" style={{ fontSize: 12.5 }}>
                OPERATOR: <strong>{user.username}</strong> ({user.email}) · ROLES:{" "}
                <span className="aegis-nav-badge">{user.roles.join(", ").toUpperCase()}</span> ·
                RESPONSE APPROVER:{" "}
                <span className="aegis-nav-badge">
                  {user.explicit_permissions.includes("response:approve")
                    ? "EXPLICITLY GRANTED"
                    : "NOT GRANTED"}
                </span>
              </div>
              <div className="aegis-mono" style={{ fontSize: 11, color: "var(--aegis-ink-muted)" }}>
                EFFECTIVE PERMISSIONS ({user.permissions.length}): {user.permissions.join(" · ")}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link href="/assets" className="aegis-btn aegis-btn-accent">
                  ASSET &amp; AGENT ROSTER
                </Link>
                <button
                  type="button"
                  className="aegis-btn"
                  onClick={async () => {
                    await logout();
                    setStatusNotice("Signed out cleanly.");
                  }}
                >
                  SIGN OUT
                </button>
              </div>
            </div>
          ) : (
            <AuthGatePanel mode="unauthenticated" workspaceTitle="M2 Platform Administration" />
          )}
        </div>
      </section>

      {/* One-Time Agent Enrollment Tokens (US-01) */}
      {user && canEnroll && (
        <section className="aegis-panel" aria-label="One-time agent enrollment tokens">
          <div className="aegis-panel-header">
            <h2 className="aegis-panel-title">Agent Enrollment Tokens (US-01 / agents:enroll)</h2>
            <span className="aegis-nav-badge">SHA-256 HASHED · SINGLE-USE</span>
          </div>
          <div className="aegis-panel-body" style={{ display: "grid", gap: 12 }}>
            <form
              onSubmit={handleIssueToken}
              style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}
            >
              <div style={{ display: "grid", gap: 4, flex: "1 1 200px" }}>
                <label htmlFor="tok-label" className="aegis-mono" style={{ fontSize: 11 }}>
                  ENDPOINT LABEL
                </label>
                <input
                  id="tok-label"
                  required
                  className="aegis-input"
                  value={tokenLabel}
                  onChange={(e) => setTokenLabel(e.target.value)}
                />
              </div>
              <div style={{ display: "grid", gap: 4, width: 130 }}>
                <label htmlFor="tok-ttl" className="aegis-mono" style={{ fontSize: 11 }}>
                  TTL (MINUTES)
                </label>
                <input
                  id="tok-ttl"
                  type="number"
                  min={1}
                  max={1440}
                  className="aegis-input"
                  value={tokenTtl}
                  onChange={(e) => setTokenTtl(Number(e.target.value) || 15)}
                />
              </div>
              <button type="submit" className="aegis-btn aegis-btn-accent" disabled={tokenBusy}>
                {tokenBusy ? "ISSUING..." : "ISSUE ONE-TIME TOKEN"}
              </button>
            </form>

            {issuedRawToken && (
              <div
                className="aegis-panel aegis-mono"
                style={{ padding: 12, borderColor: "var(--aegis-accent)", display: "grid", gap: 8 }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 700 }}>
                  ONE-TIME TOKEN (DISPLAYED ONCE — STORE SECURELY)
                </div>
                <code style={{ fontSize: 12, wordBreak: "break-all" }}>{issuedRawToken}</code>
                <div style={{ fontSize: 11, color: "var(--aegis-ink-muted)" }}>
                  Test enrollment over HTTPS:
                </div>
                <pre
                  style={{
                    margin: 0,
                    fontSize: 10.5,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-all",
                    background: "rgba(0,0,0,0.28)",
                    padding: 8
                  }}
                >
{`curl -X POST ${originHint}/api/v1/agents/enroll \\
  -H "Content-Type: application/json" \\
  -d '{"enrollment_token":"${issuedRawToken}","hostname":"${tokenLabel}","os_family":"windows","os_version":"Windows 11","machine_id":"lab-machine-001","agent_version":"0.2.0-m2"}'`}
                </pre>
              </div>
            )}

            <div style={{ overflowX: "auto" }}>
              <table className="aegis-table" aria-label="Issued enrollment tokens">
                <thead>
                  <tr>
                    <th>Prefix</th>
                    <th>Label</th>
                    <th>Status</th>
                    <th>Expires (UTC)</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {tokens.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="aegis-mono" style={{ fontSize: 11.5 }}>
                        No enrollment tokens issued yet.
                      </td>
                    </tr>
                  ) : (
                    tokens.map((tok) => (
                      <tr key={tok.id}>
                        <td className="aegis-mono" style={{ fontSize: 11 }}>
                          {tok.token_prefix}…
                        </td>
                        <td className="aegis-mono" style={{ fontSize: 11.5 }}>
                          {tok.label}
                        </td>
                        <td className="aegis-mono" style={{ fontSize: 11, fontWeight: 700 }}>
                          {tok.status.toUpperCase()}
                        </td>
                        <td className="aegis-mono" style={{ fontSize: 11 }}>
                          {tok.expires_at.replace("T", " ").slice(0, 19)}Z
                        </td>
                        <td>
                          {tok.status === "active" ? (
                            <button
                              type="button"
                              className="aegis-btn"
                              onClick={() => void handleRevokeToken(tok.id)}
                            >
                              Revoke
                            </button>
                          ) : (
                            <span className="aegis-mono" style={{ fontSize: 11, color: "var(--aegis-ink-muted)" }}>
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* User & RBAC Access Management (SEC-03) */}
      {user && canReadUsers && (
        <section className="aegis-panel" aria-label="User and RBAC management">
          <div className="aegis-panel-header">
            <h2 className="aegis-panel-title">Operator Directory &amp; RBAC Matrix (SEC-03)</h2>
            <span className="aegis-nav-badge">{users.length} OPERATORS</span>
          </div>
          <div className="aegis-panel-body" style={{ overflowX: "auto" }}>
            <table className="aegis-table" aria-label="Platform operator roles">
              <thead>
                <tr>
                  <th>Operator</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Active</th>
                  <th>Explicit response:approve</th>
                  {canManageUsers && <th>Save</th>}
                </tr>
              </thead>
              <tbody>
                {users.map((item) => {
                  const draft = draftAccess[item.id] ?? {
                    role: (item.roles[0] as AegisRole | undefined) ?? "viewer",
                    is_active: item.is_active,
                    response_approver: item.response_approver
                  };
                  return (
                    <tr key={item.id}>
                      <td className="aegis-mono" style={{ fontWeight: 700 }}>
                        {item.username}
                      </td>
                      <td className="aegis-mono" style={{ fontSize: 11.5 }}>
                        {item.email}
                      </td>
                      <td>
                        <select
                          aria-label={`Role for ${item.username}`}
                          className="aegis-select"
                          disabled={!canManageUsers}
                          value={draft.role}
                          onChange={(e) =>
                            setDraftAccess((prev) => ({
                              ...prev,
                              [item.id]: { ...draft, role: e.target.value as AegisRole }
                            }))
                          }
                        >
                          {AEGIS_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Active status for ${item.username}`}
                          disabled={!canManageUsers}
                          checked={draft.is_active}
                          onChange={(e) =>
                            setDraftAccess((prev) => ({
                              ...prev,
                              [item.id]: { ...draft, is_active: e.target.checked }
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Explicit response approver for ${item.username}`}
                          disabled={!canManageUsers}
                          checked={draft.response_approver}
                          onChange={(e) =>
                            setDraftAccess((prev) => ({
                              ...prev,
                              [item.id]: { ...draft, response_approver: e.target.checked }
                            }))
                          }
                        />
                      </td>
                      {canManageUsers && (
                        <td>
                          <button
                            type="button"
                            className="aegis-btn"
                            disabled={savingUserId === item.id}
                            onClick={() => void handleSaveUserAccess(item.id)}
                          >
                            {savingUserId === item.id ? "SAVING..." : "SAVE"}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SIEM Retention Policy Controls (NFR-08) */}
      {user && canManageUsers && (
        <section className="aegis-panel" aria-label="SIEM retention policy">
          <div className="aegis-panel-header">
            <h2 className="aegis-panel-title">SIEM Retention &amp; Purge Policy (NFR-08)</h2>
            <span className="aegis-nav-badge">CASE-HELD EVIDENCE EXCLUDED</span>
          </div>
          <div className="aegis-panel-body" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
              <div style={{ display: "grid", gap: 4, width: 150 }}>
                <label htmlFor="ret-days" className="aegis-mono" style={{ fontSize: 11 }}>
                  RETENTION WINDOW (DAYS)
                </label>
                <input
                  id="ret-days"
                  type="number"
                  min={1}
                  max={3650}
                  className="aegis-input"
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(Number(e.target.value) || 7)}
                />
              </div>
              <button
                type="button"
                className="aegis-btn aegis-btn-accent"
                disabled={retentionBusy}
                onClick={() => void handleRunRetention(true)}
              >
                {retentionBusy ? "EVALUATING..." : "RUN RETENTION DRY-RUN"}
              </button>
              <button
                type="button"
                className="aegis-btn"
                disabled={retentionBusy}
                onClick={() => void handleRunRetention(false)}
              >
                EXECUTE AUDITED PURGE
              </button>
            </div>
            {retentionReport && (
              <div className="aegis-mono" style={{ fontSize: 11.5, color: "#34d399" }}>
                {retentionReport}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Append-Only Security Audit Viewer (SEC-06) */}
      {user && (
        <section className="aegis-panel" aria-label="Security audit trail">
          <div className="aegis-panel-header">
            <h2 className="aegis-panel-title">Append-Only Security Audit Log (SEC-06)</h2>
            <span className="aegis-nav-badge">TRIGGER-PROTECTED · NO UPDATE/DELETE</span>
          </div>
          <div className="aegis-panel-body" style={{ display: "grid", gap: 10 }}>
            {!canReadAudit ? (
              <div className="aegis-mono" style={{ fontSize: 12, color: "var(--aegis-ink-muted)" }}>
                Restricted: requires <code>audit:read</code> permission (Investigator or Administrator).
              </div>
            ) : (
              <>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <select
                    aria-label="Filter audit outcome"
                    className="aegis-select"
                    value={auditOutcome}
                    onChange={(e) => setAuditOutcome(e.target.value)}
                  >
                    <option value="all">All outcomes</option>
                    <option value="allow">allow</option>
                    <option value="deny">deny</option>
                    <option value="error">error</option>
                  </select>
                  <button
                    type="button"
                    className="aegis-btn"
                    onClick={() => void loadAudit(null, false)}
                    disabled={auditLoading}
                  >
                    {auditLoading ? "LOADING..." : "REFRESH AUDIT LOG"}
                  </button>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="aegis-table" aria-label="Immutable security audit entries">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>UTC Time</th>
                        <th>Actor</th>
                        <th>Action</th>
                        <th>Resource</th>
                        <th>Outcome</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditEntries.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="aegis-mono" style={{ fontSize: 11.5 }}>
                            No audit entries match this filter.
                          </td>
                        </tr>
                      ) : (
                        auditEntries.map((entry) => (
                          <tr key={entry.id}>
                            <td className="aegis-mono" style={{ fontSize: 11 }}>
                              #{entry.id}
                            </td>
                            <td className="aegis-mono" style={{ fontSize: 11 }}>
                              {entry.occurred_at.replace("T", " ").slice(0, 19)}Z
                            </td>
                            <td className="aegis-mono" style={{ fontSize: 11 }}>
                              {entry.actor_type}:{entry.actor_id.slice(0, 8)}
                            </td>
                            <td className="aegis-mono" style={{ fontSize: 11.5, fontWeight: 700 }}>
                              {entry.action}
                            </td>
                            <td className="aegis-mono" style={{ fontSize: 11 }}>
                              {entry.resource_type}:{entry.resource_id.slice(0, 12)}
                            </td>
                            <td
                              className="aegis-mono"
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color:
                                  entry.outcome === "allow"
                                    ? "#34d399"
                                    : entry.outcome === "deny"
                                      ? "#f87171"
                                      : "#e5e83b"
                              }}
                            >
                              {entry.outcome.toUpperCase()}
                            </td>
                            <td className="aegis-mono" style={{ fontSize: 10.5, maxWidth: 260, overflowWrap: "anywhere" }}>
                              {JSON.stringify(entry.details)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {auditCursor && (
                  <div>
                    <button
                      type="button"
                      className="aegis-btn"
                      onClick={() => void loadAudit(auditCursor, true)}
                      disabled={auditLoading}
                    >
                      LOAD OLDER ENTRIES
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}
    </FlatWorkspace>
  );
}
