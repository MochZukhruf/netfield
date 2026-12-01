"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HudIcon } from "@/components/security/HudIcons";
import { SeverityBadge } from "@/components/security/SeverityBadge";
import { useTheme } from "@/components/security/ThemeProvider";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import { SpatialStage } from "@/components/spatial/SpatialStage";
import { useSpatialInput } from "@/components/spatial/SpatialProvider";
import { getDemoFixtureBundle } from "@/lib/eventSchema";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

type MenuFilter = "all" | "active" | "p0" | "p1p2";

const MODES: { id: SpatialMode; label: string }[] = [
  { id: "auto", label: "AUTO" },
  { id: "cursor", label: "CURSOR" },
  { id: "gyro", label: "GYRO" },
  { id: "off", label: "FLAT" }
];

function formatUtcClock(date: Date): string {
  return date.toISOString().slice(11, 19);
}

export function OverviewHud() {
  const bundle = useMemo(() => getDemoFixtureBundle(), []);
  const { theme, toggleTheme } = useTheme();
  const { snapshot, setMode, enableGyroFromUserGesture, recalibrateGyro } = useSpatialInput();
  const [filter, setFilter] = useState<MenuFilter>("all");
  const [clockUtc, setClockUtc] = useState<string>("06:00:00");
  const [tickerIdx, setTickerIdx] = useState<number>(0);

  useEffect(() => {
    setClockUtc(formatUtcClock(new Date()));
    const timer = setInterval(() => {
      if (!document.hidden) {
        setClockUtc(formatUtcClock(new Date()));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const rot = setInterval(() => {
      if (!document.hidden && bundle.events.length > 0) {
        setTickerIdx((prev) => (prev + 1) % bundle.events.length);
      }
    }, 4500);
    return () => clearInterval(rot);
  }, [bundle.events.length]);

  const totalEvents = bundle.events.length;
  const authFailures = bundle.events.filter(
    (e) => e.category === "authentication" && e.outcome === "failure"
  ).length;
  const uniqueHosts = new Set(bundle.events.map((e) => e.host?.hostname).filter(Boolean)).size;
  const activeEvent = bundle.events[tickerIdx] ?? bundle.events[0];

  const orbitNodes = useMemo(
    () =>
      AEGIS_WORKSPACES.filter((w) => typeof w.orbitSlot === "number").sort(
        (a, b) => (a.orbitSlot ?? 99) - (b.orbitSlot ?? 99)
      ),
    []
  );

  const visibleWorkspaces = useMemo(() => {
    return AEGIS_WORKSPACES.filter((ws) => {
      if (filter === "active") return ws.status === "ACTIVE";
      if (filter === "p0") return ws.priority === "P0";
      if (filter === "p1p2") return ws.priority === "P1" || ws.priority === "P2";
      return true;
    });
  }, [filter]);

  const railNodes = useMemo(
    () =>
      ["/events", "/detections", "/assets", "/incidents", "/settings"]
        .map((href) => AEGIS_WORKSPACES.find((w) => w.href === href))
        .filter((w): w is NonNullable<typeof w> => Boolean(w)),
    []
  );

  const motionEnabled = snapshot.mode !== "off" && !snapshot.reducedMotion;

  return (
    <SpatialStage ariaLabel="AEGIS Endfield-inspired spatial command watch HUD">
      {/* Depth Layer -60px: Full-Viewport Atmospheric Grid */}
      <DepthLayer preset="background" zPx={-60} className="ef-backdrop-layer" ariaHidden />

      {/* Depth Layer -28px: Massive Translucent Concentric Circles & Technical Reticle */}
      <DepthLayer preset="grid" zPx={-28} className="ef-giant-rings-layer" ariaHidden>
        <svg className="ef-giant-rings-svg" viewBox="0 0 800 800" fill="none">
          <circle cx="400" cy="400" r="382" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <circle
            cx="400"
            cy="400"
            r="348"
            stroke="var(--aegis-ring-stroke)"
            strokeWidth="1"
            strokeDasharray="4 10"
            className={motionEnabled ? "ef-spin-cw" : undefined}
          />
          <circle
            cx="400"
            cy="400"
            r="298"
            stroke="var(--aegis-ring-accent)"
            strokeWidth="1.25"
            strokeDasharray="64 210 22 120"
            className={motionEnabled ? "ef-spin-ccw" : undefined}
          />
          <circle cx="400" cy="400" r="240" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <circle cx="400" cy="400" r="176" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" strokeDasharray="2 6" />
          <line x1="10" y1="400" x2="790" y2="400" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <line x1="400" y1="10" x2="400" y2="790" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <line x1="120" y1="120" x2="680" y2="680" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="0.75" />
          <line x1="680" y1="120" x2="120" y2="680" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="0.75" />
        </svg>
      </DepthLayer>

      {/* TOP HUD BAR: Operator Pill (Left) + Digital Watch Readout & Circular Controls (Right) */}
      <DepthLayer preset="hud" zPx={24} className="ef-hud-top">
        <div className="ef-operator-card" aria-label="Operator profile status">
          <div className="ef-operator-avatar" aria-hidden="true">
            <span>AE</span>
          </div>
          <div>
            <div className="ef-operator-name">AEGIS // ANALYST-01</div>
            <div className="ef-operator-meta">
              <span>UID 001-SECOPS</span>
              <span>·</span>
              <span>AUTH FAIL-CLOSED M0</span>
            </div>
            <div className="ef-operator-bar" aria-hidden="true">
              <div className="ef-operator-bar-fill" />
            </div>
          </div>
        </div>

        <div className="ef-top-right">
          <div className="ef-watch-readout">
            <div className="ef-watch-time" aria-label="UTC operational clock">
              {clockUtc}
            </div>
            <div className="ef-watch-sub">UTC · DEMO FIXTURES ONLY · NOT LIVE</div>
          </div>

          <button
            type="button"
            className="ef-circle-btn"
            onClick={() => {
              void enableGyroFromUserGesture();
            }}
            aria-pressed={snapshot.orientationStatus === "active"}
            title="Enable hardware orientation gyro (requires HTTPS on iPad)"
          >
            <span>GYRO</span>
          </button>

          <button
            type="button"
            className="ef-circle-btn"
            onClick={() => {
              recalibrateGyro();
            }}
            title="Recalibrate neutral device pose"
          >
            <span>ZERO</span>
          </button>

          <button
            type="button"
            className="ef-circle-btn"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            title="Toggle Light / Dark frosted HUD theme"
          >
            <span>{theme === "dark" ? "LGT" : "DRK"}</span>
          </button>

          <Link href="/settings" className="ef-circle-btn" aria-label="Open spatial and platform settings" title="Settings">
            <HudIcon name="sliders" size={16} />
          </Link>
        </div>
      </DepthLayer>

      {/* CENTER STAGE: Left Circular Orbital Wheel + Center 12-Icon Matrix + Far-Right Circular Rail */}
      <div className="ef-hud-center">
        {/* LEFT: Translucent Concentric Circular Menu Wheel */}
        <DepthLayer preset="hud" zPx={28} className="ef-wheel-column">
          <div className="ef-wheel-stage" aria-label="Orbital circular command menu">
            <div className="ef-wheel-outer-glass" aria-hidden="true" />
            <div className="ef-wheel-dashed-ring" aria-hidden="true" />

            <div className="ef-wheel-core">
              <span className="ef-wheel-core-eyebrow">ENDFIELD-CLASS HUD</span>
              <div className="ef-wheel-core-title">WATCH</div>
              <div className="aegis-mono" style={{ fontSize: 9.5, color: "var(--aegis-ink-muted)", marginTop: 2 }}>
                SPATIAL {snapshot.mode.toUpperCase()} · {snapshot.maxAngleDeg}°
              </div>

              <div className="ef-wheel-core-metrics">
                <div>
                  <span className="ef-metric-num">{String(totalEvents).padStart(2, "0")}</span>
                  <span className="ef-metric-lbl">Events</span>
                </div>
                <div>
                  <span className="ef-metric-num" style={{ color: "var(--aegis-sev-high)" }}>
                    {String(authFailures).padStart(2, "0")}
                  </span>
                  <span className="ef-metric-lbl">Auth Fail</span>
                </div>
                <div>
                  <span className="ef-metric-num">{String(uniqueHosts).padStart(2, "0")}</span>
                  <span className="ef-metric-lbl">Hosts</span>
                </div>
              </div>
            </div>

            {/* 6 Floating Transparent Circular Menu Orbs */}
            {orbitNodes.map((node) => (
              <Link
                key={node.code}
                href={node.href}
                className={`ef-orbit-orb ef-orb-${node.orbitSlot}`}
                title={`${node.title} (${node.milestone})`}
                aria-label={`${node.title} workspace`}
              >
                <HudIcon name={node.icon} size={20} />
                <span className="ef-orbit-orb-label">{node.shortLabel}</span>
              </Link>
            ))}
          </div>

          <div className="ef-status-pills">
            <div className="ef-status-pill">
              <span style={{ color: "var(--aegis-ink-muted)" }}>INPUT</span>
              <strong>{snapshot.activeSource.toUpperCase()}</strong>
            </div>
            <div className="ef-status-pill">
              <span style={{ color: "var(--aegis-ink-muted)" }}>GYRO</span>
              <strong>{snapshot.orientationStatus.toUpperCase()}</strong>
            </div>
          </div>
        </DepthLayer>

        {/* CENTER-RIGHT: Iconic Endfield 4x3 Translucent Glass Icon Menu Grid */}
        <DepthLayer preset="workspace" zPx={12} className="ef-menu-panel">
          <div className="ef-menu-header-strip">
            <div>
              <div className="aegis-mono" style={{ fontSize: 10, color: "var(--aegis-accent)", letterSpacing: "0.14em" }}>
                SYSTEM TERMINAL // 12 WORKSPACES
              </div>
              <h1 className="aegis-mono" style={{ margin: "2px 0 0", fontSize: 17, fontWeight: 800, letterSpacing: "0.08em" }}>
                TACTICAL COMMAND MENU
              </h1>
            </div>

            <div className="ef-filter-pills" role="group" aria-label="Filter menu modules">
              {(
                [
                  { id: "all", label: "ALL [12]" },
                  { id: "active", label: "ACTIVE [3]" },
                  { id: "p0", label: "P0 MVP [6]" },
                  { id: "p1p2", label: "P1/P2 [6]" }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className="ef-filter-pill"
                  aria-pressed={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ef-icon-grid" aria-label="Tactical menu tiles">
            {visibleWorkspaces.map((ws) => (
              <Link
                key={ws.code}
                href={ws.href}
                className="ef-icon-tile"
                title={ws.subtitle}
              >
                <div className="ef-tile-toprow">
                  <span>{ws.code.replace("MOD-", "")}</span>
                  <span
                    className="ef-tile-live-dot"
                    style={{
                      background:
                        ws.status === "ACTIVE" ? "var(--aegis-status-ok)" : "var(--aegis-border-strong)"
                    }}
                    title={ws.status === "ACTIVE" ? "Active prototype module" : `Scheduled ${ws.milestone}`}
                  />
                </div>

                <span className="ef-tile-circle-medallion">
                  <HudIcon name={ws.icon} size={22} />
                </span>

                <div>
                  <h2 className="ef-tile-title">{ws.title}</h2>
                  <div className="ef-tile-sub">{`${ws.priority} · ${ws.milestone}`}</div>
                </div>
              </Link>
            ))}
          </div>
        </DepthLayer>

        {/* FAR-RIGHT: Vertical Circular Quick-Switch Rail */}
        <DepthLayer preset="hud" zPx={20} className="ef-right-rail">
          {railNodes.map((node) => (
            <Link
              key={node.code}
              href={node.href}
              className="ef-circle-btn"
              title={`${node.title} (${node.code})`}
              aria-label={`Quick jump to ${node.title}`}
            >
              <HudIcon name={node.icon} size={16} />
            </Link>
          ))}
        </DepthLayer>
      </div>

      {/* BOTTOM HUD BAR: Single-Line Synthetic Event Ticker + Spatial Mode Switcher */}
      <DepthLayer preset="hud" zPx={18} className="ef-hud-bottom">
        <div className="ef-ticker-bar" aria-label="Synthetic event log ticker">
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <SeverityBadge severity={activeEvent?.severity ?? "info"} />
            <span className="ef-ticker-text">
              {activeEvent
                ? `${activeEvent.source} :: ${activeEvent.action} [${activeEvent.outcome}] · ${activeEvent.host?.hostname ?? "lab"} · ${activeEvent.actor?.user ?? "n/a"}`
                : "No synthetic events loaded"}
            </span>
          </div>
          <Link href="/events" className="ef-filter-pill" style={{ whiteSpace: "nowrap" }}>
            EVENT LOG →
          </Link>
        </div>

        <div className="ef-bottom-controls" role="group" aria-label="Spatial motion mode">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className="ef-filter-pill"
              aria-pressed={snapshot.mode === m.id}
              onClick={() => setMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </DepthLayer>
    </SpatialStage>
  );
}
