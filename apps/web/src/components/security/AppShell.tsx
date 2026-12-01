"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useTheme } from "./ThemeProvider";

interface NavItem {
  href: string;
  label: string;
  badge: string;
  section: "MVP" | "ROADMAP";
}

const NAV_ITEMS: NavItem[] = [
  { href: "/overview", label: "Overview HUD", badge: "M1", section: "MVP" },
  { href: "/events", label: "Event Log", badge: "FLAT", section: "MVP" },
  { href: "/settings", label: "Settings & Motion", badge: "CFG", section: "MVP" },
  { href: "/detections", label: "Detections", badge: "M4", section: "ROADMAP" },
  { href: "/assets", label: "Assets", badge: "M2", section: "ROADMAP" },
  { href: "/incidents", label: "Incidents", badge: "M5", section: "ROADMAP" }
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  const mvpItems = NAV_ITEMS.filter((item) => item.section === "MVP");
  const roadmapItems = NAV_ITEMS.filter((item) => item.section === "ROADMAP");

  return (
    <div className="aegis-shell">
      <div className="aegis-demo-banner" role="region" aria-label="Environment notice">
        <span>AEGIS M0/M1 PROTOTYPE — DEMO FIXTURES ONLY (NOT LIVE TELEMETRY)</span>
        <span>LOCAL MOTION ONLY · ZERO TELEMETRY UPLOAD · IPAD GYRO GATE: PENDING HARDWARE TEST</span>
      </div>

      <aside className="aegis-sidebar" aria-label="Primary navigation">
        <div className="aegis-brand">
          <div>
            <span className="aegis-brand-title">AEGIS</span>
            <span className="aegis-brand-sub">SECOPS CONSOLE v0.1</span>
          </div>
          <span className="aegis-nav-badge">P0</span>
        </div>

        <nav className="aegis-nav" aria-label="Workspaces">
          <div className="aegis-nav-section">Active Workspaces</div>
          {mvpItems.map((item) => {
            const active = pathname === item.href || (item.href === "/overview" && pathname === "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className="aegis-nav-link"
                aria-current={active ? "page" : undefined}
              >
                <span>{item.label}</span>
                <span className="aegis-nav-badge">{item.badge}</span>
              </Link>
            );
          })}

          <div className="aegis-nav-section">Scheduled Milestones</div>
          {roadmapItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="aegis-nav-link"
                aria-current={active ? "page" : undefined}
              >
                <span>{item.label}</span>
                <span className="aegis-nav-badge">{item.badge}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <header className="aegis-header">
        <div className="aegis-header-meta">
          <span className="aegis-mono" style={{ fontSize: 12, fontWeight: 700 }}>
            WORKSPACE // {(pathname || "/overview").toUpperCase()}
          </span>
          <span className="aegis-nav-badge">AUTH: FAIL-CLOSED M0</span>
        </div>

        <div className="aegis-header-meta">
          <button
            type="button"
            className="aegis-btn"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          >
            THEME: {theme.toUpperCase()}
          </button>
        </div>
      </header>

      <main className="aegis-main" id="main-content">
        {children}
      </main>
    </div>
  );
}
