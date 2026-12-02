"use client";

import Link from "next/link";

interface AuthGatePanelProps {
  mode: "unauthenticated" | "forbidden";
  workspaceTitle: string;
  requiredPermission?: string;
}

export function AuthGatePanel({
  mode,
  workspaceTitle,
  requiredPermission
}: AuthGatePanelProps) {
  if (mode === "unauthenticated") {
    return (
      <section className="aegis-panel" aria-label="Authentication required">
        <div className="aegis-panel-header">
          <h2 className="aegis-panel-title">{workspaceTitle} — Authentication Required (401)</h2>
          <span className="aegis-nav-badge">SEC-02 / FAIL-CLOSED</span>
        </div>
        <div className="aegis-panel-body" style={{ display: "grid", gap: 12 }}>
          <p style={{ margin: 0, color: "var(--aegis-ink-muted)", fontSize: 13 }}>
            AEGIS enforces fail-closed authentication on all live security data and platform controls.
            Sign in with an operator account (or complete first-run Administrator bootstrap) to access{" "}
            <strong>{workspaceTitle}</strong>.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/login" className="aegis-btn aegis-btn-accent">
              OPERATOR SIGN IN / BOOTSTRAP
            </Link>
            <Link href="/overview" className="aegis-btn">
              RETURN TO WATCH HUD
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="aegis-panel" aria-label="Insufficient permissions">
      <div className="aegis-panel-header">
        <h2 className="aegis-panel-title">{workspaceTitle} — Access Restricted (403)</h2>
        <span className="aegis-nav-badge">SEC-03 / DENY BY DEFAULT</span>
      </div>
      <div className="aegis-panel-body" style={{ display: "grid", gap: 10 }}>
        <p style={{ margin: 0, color: "var(--aegis-ink-muted)", fontSize: 13 }}>
          Your current operator role does not hold the required permission
          {requiredPermission ? (
            <>
              {" "}
              <code className="aegis-mono">{requiredPermission}</code>
            </>
          ) : null}
          . Denied attempts are recorded in the append-only security audit trail.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/settings" className="aegis-btn">
            VIEW MY PERMISSIONS
          </Link>
          <Link href="/overview" className="aegis-btn">
            RETURN TO WATCH HUD
          </Link>
        </div>
      </div>
    </section>
  );
}
