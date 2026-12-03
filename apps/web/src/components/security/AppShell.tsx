"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "./AuthProvider";
import { HudIcon } from "./HudIcons";
import { useTheme } from "./ThemeProvider";
import { ScreenSpaceOverlay } from "@/components/spatial/ScreenSpaceOverlay";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { user, loading: authLoading } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const isWatchHud = pathname === "/" || pathname === "/overview";

  // Desktop hotkey: Backquote (`) jumps back to Watch Menu HUD when not typing in an input
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "`" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      if (!isWatchHud) {
        event.preventDefault();
        router.push("/overview");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isWatchHud, router]);

  if (isWatchHud) {
    return (
      <div className="aegis-shell">
        <main className="aegis-main-watch" id="main-content">
          {children}
        </main>
      </div>
    );
  }

  const currentWs = AEGIS_WORKSPACES.find((w) => w.href === pathname);

  return (
    <div className="aegis-shell">
      <header className="aegis-topbar">
        <div className="aegis-topbar-row">
          <div className="aegis-topbar-left">
            <Link href="/overview" className="aegis-btn aegis-btn-accent" aria-label="Return to Watch Menu HUD">
              ← WATCH HUD
            </Link>
            <span className="aegis-mono aegis-topbar-title">
              {currentWs ? `${currentWs.code} · ${currentWs.title.toUpperCase()}` : pathname.toUpperCase()}
            </span>
            <span className="aegis-nav-badge aegis-hide-compact">
              {pathname === "/events"
                ? "M3 SIEM LIVE"
                : pathname === "/assets" || pathname === "/settings" || pathname === "/login"
                  ? "M2 LIVE RBAC"
                  : "SCHEDULED"}
            </span>
          </div>

          <div className="aegis-header-meta">
            {authLoading ? (
              <span className="aegis-nav-badge aegis-hide-compact">AUTH: SYNCING</span>
            ) : user ? (
              <Link
                href="/settings"
                className="aegis-btn"
                aria-label="Active operator session and permissions"
              >
                {user.username.toUpperCase()} · {(user.roles[0] ?? "viewer").toUpperCase()}
              </Link>
            ) : (
              <Link href="/login" className="aegis-btn aegis-btn-accent" aria-label="Sign in to AEGIS">
                SIGN IN
              </Link>
            )}
            <button
              type="button"
              className="aegis-btn"
              onClick={() => setMenuOpen(true)}
              aria-label="Open all 12 modules tactical menu"
            >
              MODULES [12]
            </button>
            <button
              type="button"
              className="aegis-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            >
              {theme === "dark" ? "LIGHT" : "DARK"}
            </button>
          </div>
        </div>

        {/* Touch-friendly horizontal scrollable workspace rail for iPad, Android tablets, and desktop */}
        <nav className="aegis-tablet-rail" aria-label="Workspace quick navigation">
          {AEGIS_WORKSPACES.filter((ws) => ws.href !== "/overview").map((ws) => {
            const active = pathname === ws.href;
            return (
              <Link
                key={ws.code}
                href={ws.href}
                className="aegis-rail-pill"
                aria-current={active ? "page" : undefined}
              >
                <HudIcon name={ws.icon} size={14} />
                <span>{ws.title}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="aegis-main" id="main-content">
        {children}
      </main>

      <ScreenSpaceOverlay
        open={menuOpen}
        title="AEGIS Tactical Module Directory [12]"
        onClose={() => setMenuOpen(false)}
      >
        <div className="aegis-dir-grid">
          {AEGIS_WORKSPACES.map((ws) => (
            <Link
              key={ws.code}
              href={ws.href}
              className="aegis-panel aegis-dir-card"
              onClick={() => setMenuOpen(false)}
            >
              <div className="aegis-mono aegis-dir-meta">
                <span>{ws.code}</span>
                <span>{ws.priority}</span>
              </div>
              <HudIcon name={ws.icon} size={20} />
              <div>
                <div className="aegis-mono" style={{ fontSize: 12.5, fontWeight: 800 }}>
                  {ws.title}
                </div>
                <div className="aegis-mono" style={{ fontSize: 10, color: "var(--aegis-ink-muted)" }}>
                  {ws.milestone}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </ScreenSpaceOverlay>
    </div>
  );
}
