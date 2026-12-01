"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { HudIcon } from "./HudIcons";
import { useTheme } from "./ThemeProvider";
import { ScreenSpaceOverlay } from "@/components/spatial/ScreenSpaceOverlay";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

const TOP_NAV_HREFS = ["/overview", "/events", "/detections", "/assets", "/incidents", "/settings"];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const quickLinks = TOP_NAV_HREFS.map((href) =>
    AEGIS_WORKSPACES.find((w) => w.href === href)
  ).filter((w): w is NonNullable<typeof w> => Boolean(w));

  return (
    <div className="aegis-shell">
      <div className="aegis-demo-banner" role="region" aria-label="Environment notice">
        <span>AEGIS M0/M1 PROTOTYPE — DEMO FIXTURES ONLY (NOT LIVE TELEMETRY)</span>
        <span>LOCAL MOTION ONLY · ZERO TELEMETRY UPLOAD · IPAD GYRO GATE: PENDING HARDWARE TEST</span>
      </div>

      <header className="aegis-topbar">
        <div className="aegis-topbar-left">
          <Link href="/overview" className="aegis-brand-inline" aria-label="AEGIS Watch HUD Home">
            <span className="aegis-brand-orb" aria-hidden="true">AE</span>
            <span>
              <span className="aegis-brand-title">AEGIS</span>
              <span className="aegis-brand-sub">SECOPS WATCH HUD v0.1</span>
            </span>
          </Link>

          <nav className="aegis-top-nav" aria-label="Primary workspaces">
            {quickLinks.map((item) => {
              const active = pathname === item.href || (item.href === "/overview" && pathname === "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="aegis-top-pill"
                  aria-current={active ? "page" : undefined}
                >
                  <HudIcon name={item.icon} size={13} />
                  <span>{item.shortLabel}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="aegis-header-meta">
          <span className="aegis-nav-badge">AUTH: FAIL-CLOSED M0</span>
          <button
            type="button"
            className="aegis-btn"
            onClick={() => setMenuOpen(true)}
            aria-label="Open all 12 modules tactical menu"
          >
            ALL MODULES [12]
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
        <div style={{ display: "grid", gap: 10 }}>
          {AEGIS_WORKSPACES.map((ws) => (
            <Link
              key={ws.code}
              href={ws.href}
              className="endfield-menu-tile endfield-menu-tile-compact"
              onClick={() => setMenuOpen(false)}
            >
              <div className="endfield-tile-top">
                <div>
                  <div className="endfield-tile-code">
                    {ws.code} · {ws.priority} · {ws.milestone}
                  </div>
                  <div className="endfield-tile-name">{ws.title}</div>
                  <p className="endfield-tile-desc">{ws.subtitle}</p>
                </div>
                <span className="endfield-tile-circle-icon">
                  <HudIcon name={ws.icon} size={17} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </ScreenSpaceOverlay>
    </div>
  );
}
