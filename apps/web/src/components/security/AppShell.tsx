"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { HudIcon } from "./HudIcons";
import { useTheme } from "./ThemeProvider";
import { ScreenSpaceOverlay } from "@/components/spatial/ScreenSpaceOverlay";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const isWatchHud = pathname === "/" || pathname === "/overview";

  // EndfieldHUD-inspired hotkey: Backquote (`) jumps back to Watch Menu HUD when not typing in an input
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
        <div className="aegis-topbar-left">
          <Link href="/overview" className="aegis-btn aegis-btn-accent" aria-label="Return to Watch Menu HUD">
            ← WATCH MENU [`]
          </Link>
          <span className="aegis-mono" style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.08em" }}>
            {currentWs ? `${currentWs.code} · ${currentWs.title.toUpperCase()}` : pathname.toUpperCase()}
          </span>
          <span className="aegis-nav-badge">DEMO FIXTURES ONLY</span>
        </div>

        <div className="aegis-header-meta">
          <span className="aegis-nav-badge">AUTH: FAIL-CLOSED M0</span>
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
      </header>

      <main className="aegis-main" id="main-content">
        {children}
      </main>

      <ScreenSpaceOverlay
        open={menuOpen}
        title="AEGIS Tactical Module Directory [12]"
        onClose={() => setMenuOpen(false)}
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
          {AEGIS_WORKSPACES.map((ws) => (
            <Link
              key={ws.code}
              href={ws.href}
              className="aegis-panel"
              style={{
                padding: 12,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
                textAlign: "center"
              }}
              onClick={() => setMenuOpen(false)}
            >
              <div className="aegis-mono" style={{ width: "100%", display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--aegis-ink-muted)" }}>
                <span>{ws.code}</span>
                <span>{ws.priority}</span>
              </div>
              <HudIcon name={ws.icon} size={18} />
              <div>
                <div className="aegis-mono" style={{ fontSize: 12, fontWeight: 800 }}>{ws.title}</div>
                <div className="aegis-mono" style={{ fontSize: 10, color: "var(--aegis-ink-muted)" }}>{ws.milestone}</div>
              </div>
            </Link>
          ))}
        </div>
      </ScreenSpaceOverlay>
    </div>
  );
}
