"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/security/AuthProvider";
import { FlatWorkspace } from "@/components/spatial/FlatWorkspace";

type AuthTab = "login" | "signup";

interface AuthStatusResponse {
  configured: boolean;
  initialized: boolean;
  degraded?: boolean;
}

export function LoginWorkspace({ onAuthenticated }: { onAuthenticated?: () => void } = {}) {
  const router = useRouter();
  const { user, loading: authLoading, refresh, logout } = useAuth();
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [tab, setTab] = useState<AuthTab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [bootstrapAdmin, setBootstrapAdmin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/auth/status", { cache: "no-store" })
      .then((res) => res.json() as Promise<AuthStatusResponse>)
      .then((data) => {
        if (!active) return;
        setStatus(data);
        if (data.configured && !data.initialized) {
          setTab("signup");
          setBootstrapAdmin(true);
        }
      })
      .catch(() => {
        if (active) setStatus({ configured: false, initialized: false });
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    setSubmitting(true);

    try {
      const endpoint = tab === "login" ? "/api/v1/auth/login" : "/api/v1/auth/signup";
      const payload =
        tab === "login"
          ? {
              email,
              password,
              bootstrap_admin: Boolean(!status?.initialized && bootstrapAdmin)
            }
          : {
              email,
              password,
              username: username.trim() || undefined,
              bootstrap_admin: Boolean(!status?.initialized && bootstrapAdmin)
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload)
      });

      const body = (await res.json()) as {
        user?: unknown;
        email_confirmation_required?: boolean;
        message?: string;
        error?: { code?: string; message?: string };
      };

      if (!res.ok) {
        setErrorMsg(
          body.error?.message
            ? `[${body.error.code ?? res.status}] ${body.error.message}`
            : `Authentication failed (${res.status})`
        );
        return;
      }

      if (body.email_confirmation_required) {
        setNoticeMsg(
          body.message ??
            "Account created. Please confirm your email address, then return here to sign in."
        );
        setTab("login");
        return;
      }

      await refresh();
      if (onAuthenticated) {
        onAuthenticated();
      } else {
        router.push("/settings");
      }
    } catch {
      setErrorMsg("Network error while contacting AEGIS authentication service");
    } finally {
      setSubmitting(false);
    }
  };

  const needsBootstrap = Boolean(status?.configured && !status?.initialized);

  return (
    <FlatWorkspace ariaLabel="AEGIS operator authentication">
      <div style={{ maxWidth: 620, margin: "0 auto", width: "100%", display: "grid", gap: 16 }}>
        <section className="aegis-panel" aria-label="Authentication status">
          <div className="aegis-panel-header">
            <h1 className="aegis-panel-title">AEGIS Operator Authentication (FR-01 / SEC-02)</h1>
            <span className="aegis-nav-badge">
              {status === null
                ? "CHECKING..."
                : !status.configured
                  ? "UNCONFIGURED"
                  : needsBootstrap
                    ? "FIRST-RUN BOOTSTRAP"
                    : "RBAC ACTIVE"}
            </span>
          </div>

          <div className="aegis-panel-body" style={{ display: "grid", gap: 14 }}>
            {authLoading ? (
              <div className="aegis-mono" style={{ fontSize: 12 }}>
                Verifying server-side session...
              </div>
            ) : user ? (
              <div style={{ display: "grid", gap: 12 }}>
                <div className="aegis-mono" style={{ fontSize: 13 }}>
                  Signed in as <strong>{user.username}</strong> ({user.email}) · Role:{" "}
                  <span className="aegis-nav-badge">{user.roles.join(", ").toUpperCase()}</span>
                </div>
                <div className="aegis-mono" style={{ fontSize: 11.5, color: "var(--aegis-ink-muted)" }}>
                  Effective permissions ({user.permissions.length}): {user.permissions.join(", ")}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Link href="/assets" className="aegis-btn aegis-btn-accent">
                    OPEN ASSET ROSTER
                  </Link>
                  <Link href="/settings" className="aegis-btn">
                    OPEN PLATFORM SETTINGS
                  </Link>
                  <button
                    type="button"
                    className="aegis-btn"
                    onClick={async () => {
                      await logout();
                      setNoticeMsg("Signed out and invalidated session cookie.");
                    }}
                  >
                    SIGN OUT
                  </button>
                </div>
              </div>
            ) : (
              <>
                {needsBootstrap && (
                  <div
                    className="aegis-panel"
                    style={{
                      borderColor: "var(--aegis-accent)",
                      padding: 12,
                      display: "grid",
                      gap: 4
                    }}
                  >
                    <div className="aegis-mono" style={{ fontSize: 12, fontWeight: 700 }}>
                      ONE-TIME ADMINISTRATOR BOOTSTRAP OPEN
                    </div>
                    <p style={{ margin: 0, fontSize: 12.5, color: "var(--aegis-ink-muted)" }}>
                      No active Administrator exists in the database yet. The first registered
                      operator may claim the <strong>administrator</strong> role atomically. Once
                      claimed, bootstrap locks permanently and all new accounts default to read-only{" "}
                      <strong>viewer</strong>.
                    </p>
                  </div>
                )}

                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className={`aegis-btn ${tab === "login" ? "aegis-btn-accent" : ""}`}
                    onClick={() => {
                      setTab("login");
                      setErrorMsg(null);
                    }}
                  >
                    SIGN IN
                  </button>
                  <button
                    type="button"
                    className={`aegis-btn ${tab === "signup" ? "aegis-btn-accent" : ""}`}
                    onClick={() => {
                      setTab("signup");
                      setErrorMsg(null);
                    }}
                  >
                    {needsBootstrap ? "BOOTSTRAP ADMINISTRATOR" : "REGISTER OPERATOR (VIEWER)"}
                  </button>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="aegis-mono"
                    style={{
                      padding: 10,
                      border: "1px solid #d94b4b",
                      background: "rgba(217, 75, 75, 0.12)",
                      fontSize: 12
                    }}
                  >
                    {errorMsg}
                  </div>
                )}

                {noticeMsg && (
                  <div
                    role="status"
                    className="aegis-mono"
                    style={{
                      padding: 10,
                      border: "1px solid var(--aegis-accent)",
                      background: "rgba(229, 232, 59, 0.08)",
                      fontSize: 12
                    }}
                  >
                    {noticeMsg}
                  </div>
                )}

                <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
                  {tab === "signup" && (
                    <div style={{ display: "grid", gap: 4 }}>
                      <label htmlFor="auth-username" className="aegis-mono" style={{ fontSize: 11 }}>
                        OPERATOR HANDLE (OPTIONAL, 2–32 ASCII)
                      </label>
                      <input
                        id="auth-username"
                        type="text"
                        className="aegis-input"
                        placeholder="e.g. soc-admin"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        autoComplete="username"
                      />
                    </div>
                  )}

                  <div style={{ display: "grid", gap: 4 }}>
                    <label htmlFor="auth-email" className="aegis-mono" style={{ fontSize: 11 }}>
                      OPERATOR EMAIL
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      className="aegis-input"
                      placeholder="operator@lab.local"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                    />
                  </div>

                  <div style={{ display: "grid", gap: 4 }}>
                    <label htmlFor="auth-password" className="aegis-mono" style={{ fontSize: 11 }}>
                      PASSWORD {tab === "signup" ? "(MIN 10 CHARACTERS)" : ""}
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={tab === "signup" ? 10 : 1}
                      className="aegis-input"
                      placeholder="••••••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={tab === "login" ? "current-password" : "new-password"}
                    />
                  </div>

                  {needsBootstrap && (
                    <label
                      className="aegis-mono"
                      style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}
                    >
                      <input
                        type="checkbox"
                        checked={bootstrapAdmin}
                        onChange={(e) => setBootstrapAdmin(e.target.checked)}
                      />
                      Claim first-run Administrator role (locks permanently after 1 admin exists)
                    </label>
                  )}

                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <button
                      type="submit"
                      className="aegis-btn aegis-btn-accent"
                      disabled={submitting || status?.configured === false}
                    >
                      {submitting
                        ? "AUTHENTICATING..."
                        : tab === "login"
                          ? "AUTHENTICATE SESSION"
                          : needsBootstrap && bootstrapAdmin
                            ? "CREATE FIRST ADMINISTRATOR"
                            : "CREATE VIEWER ACCOUNT"}
                    </button>
                    <Link href="/overview" className="aegis-btn">
                      BACK TO WATCH HUD
                    </Link>
                  </div>
                </form>

                <div
                  className="aegis-mono"
                  style={{
                    fontSize: 11,
                    color: "var(--aegis-ink-muted)",
                    borderTop: "1px solid var(--aegis-border)",
                    paddingTop: 10
                  }}
                >
                  Sessions use server-verified HttpOnly/SameSite cookies, same-origin CSRF checks,
                  and dual-layer RBAC (API route guards + PostgreSQL RLS).
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </FlatWorkspace>
  );
}
