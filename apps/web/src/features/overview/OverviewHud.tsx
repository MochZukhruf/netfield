"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HudIcon, type HudIconName } from "@/components/security/HudIcons";
import { SeverityBadge } from "@/components/security/SeverityBadge";
import { useTheme } from "@/components/security/ThemeProvider";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import { SpatialStage } from "@/components/spatial/SpatialStage";
import { useSpatialInput } from "@/components/spatial/SpatialProvider";
import { TacticalLensMap } from "@/features/overview/TacticalLensMap";
import { getDemoFixtureBundle } from "@/lib/eventSchema";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

type CenterLensTab = "system" | "display" | "events" | "security";

const LEFT_CURVED_TABS: { id: CenterLensTab; label: string; icon: HudIconName }[] = [
  { id: "system", label: "System", icon: "radar" },
  { id: "display", label: "Display", icon: "sliders" },
  { id: "events", label: "Events", icon: "terminal" },
  { id: "security", label: "About", icon: "shield" }
];

const RIGHT_WING_HREFS = [
  ["/events", "/detections"],
  ["/assets", "/incidents"],
  ["/network", "/investigations"],
  ["/evidence", "/intelligence"],
  ["/automation", "/vulnerabilities"]
];

const MODES: SpatialMode[] = ["auto", "cursor", "gyro", "off"];

function formatUtcClock(date: Date): { time: string; dateStr: string } {
  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return {
    time: date.toISOString().slice(11, 19),
    dateStr: `${days[date.getUTCDay()]} ${months[date.getUTCMonth()]} ${date.getUTCDate()}`
  };
}

export function OverviewHud() {
  const bundle = useMemo(() => getDemoFixtureBundle(), []);
  const { theme, toggleTheme } = useTheme();
  const { snapshot, setMode, enableGyroFromUserGesture, recalibrateGyro } = useSpatialInput();
  const [lensTab, setLensTab] = useState<CenterLensTab>("system");
  const [clock, setClock] = useState<{ time: string; dateStr: string }>({
    time: "06:00:00",
    dateStr: "TUE DEC 1"
  });

  useEffect(() => {
    setClock(formatUtcClock(new Date()));
    const timer = setInterval(() => {
      if (!document.hidden) {
        setClock(formatUtcClock(new Date()));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const totalEvents = bundle.events.length;
  const authFailures = bundle.events.filter(
    (e) => e.category === "authentication" && e.outcome === "failure"
  ).length;
  const uniqueHosts = new Set(bundle.events.map((e) => e.host?.hostname).filter(Boolean)).size;

  const rightRows = useMemo(
    () =>
      RIGHT_WING_HREFS.map((pair) =>
        pair
          .map((href) => AEGIS_WORKSPACES.find((w) => w.href === href))
          .filter((w): w is NonNullable<typeof w> => Boolean(w))
      ),
    []
  );

  const motionEnabled = snapshot.mode !== "off" && !snapshot.reducedMotion;

  return (
    <SpatialStage ariaLabel="AEGIS EndfieldHUD-style circular spatial watch interface">
      {/* LAYER -36px: Outer Concentric Rings + Flared Wing Brackets (1:1 EndfieldHUD Silhouette) */}
      <DepthLayer preset="background" zPx={-36} className="ehud-frame-layer" ariaHidden>
        <svg className="ehud-frame-svg" viewBox="0 0 860 700" fill="none">
          {/* Outer faint circular frame */}
          <circle cx="430" cy="350" r="326" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <circle
            cx="430"
            cy="350"
            r="268"
            stroke="var(--aegis-ring-stroke)"
            strokeWidth="1"
            strokeDasharray="3 12"
            className={motionEnabled ? "ehud-ring-rot" : undefined}
          />
          {/* Inner precision arc right outside center lens */}
          <circle cx="430" cy="350" r="222" stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />
          <path
            d="M430 128 A222 222 0 0 1 638 274"
            stroke="var(--aegis-ring-accent)"
            strokeWidth="2.2"
          />

          {/* Left Flared Wing Outline Bracket */}
          <path
            d="M150 172 C74 268 70 434 156 544 L112 588 C18 456 22 246 112 124 Z"
            stroke="var(--aegis-ring-stroke)"
            strokeWidth="1.2"
            fill="rgba(255,255,255,0.015)"
          />
          {/* Right Flared Wing Outline Bracket */}
          <path
            d="M710 172 C786 268 790 434 704 544 L748 588 C842 456 838 246 748 124 Z"
            stroke="var(--aegis-ring-stroke)"
            strokeWidth="1.2"
            fill="rgba(255,255,255,0.015)"
          />

          {/* Technical Crosshair Plus Markers */}
          <path d="M620 74h10M625 69v10" stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />
          <path d="M180 598h10M185 593v10" stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />
          <path d="M674 590h10M679 585v10" stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />
        </svg>
      </DepthLayer>

      {/* LAYER +26px: Top-Left Brand + Micro Telemetry Stats */}
      <DepthLayer preset="hud" zPx={26} className="ehud-top-left-meta">
        <div className="ehud-title-brand">AEGISHUD</div>
        <div className="ehud-title-sub">SYSTEM INTERFACE</div>
        <div className="ehud-micro-stats">
          <div className="ehud-micro-stat-row">
            <span className="ehud-warn-tri" aria-hidden="true">▲</span>
            <span>EVENTS {String(totalEvents).padStart(2, "0")} DEMO</span>
          </div>
          <div className="ehud-micro-stat-row">
            <span className="ehud-warn-tri" aria-hidden="true">▲</span>
            <span>AUTH FAIL {String(authFailures).padStart(2, "0")}</span>
          </div>
        </div>
      </DepthLayer>

      {/* LAYER +28px: Top-Center-Right Rounded Status Pill (matching 920 / 360) */}
      <DepthLayer preset="hud" zPx={28} className="ehud-top-counter">
        <span className="ehud-counter-orb" aria-hidden="true">A</span>
        <span>{String(totalEvents).padStart(2, "0")} / 12</span>
      </DepthLayer>

      {/* LAYER +34px: Top-Right Floating Dark Clock Widget with Signal-Yellow Header */}
      <DepthLayer preset="hud" zPx={34} className="ehud-clock-card">
        <div className="ehud-clock-datebar">
          <span>{clock.dateStr}</span>
          <span>UTC</span>
        </div>
        <div className="ehud-clock-main">
          <span className="ehud-clock-digits" aria-label="UTC operational clock">
            {clock.time}
          </span>
          <span className="aegis-mono" style={{ fontSize: 9, color: "var(--aegis-accent)" }}>
            {snapshot.mode.toUpperCase()}
          </span>
        </div>
        <div className="ehud-clock-footer">
          <span>DEMO FIXTURE</span>
          <span className="ehud-rec-dot">● M0 FAIL-CLOSED</span>
        </div>
      </DepthLayer>

      {/* LAYER 0px: CENTERPIECE — Giant 408px Circular Tactical Lens */}
      <DepthLayer preset="workspace" zPx={0} className="ehud-center-lens">
        <div className="ehud-lens-grid" aria-hidden="true" />

        <div className="ehud-lens-top">
          <div>
            <div className="ehud-lens-sub">AEGIS // SECTOR</div>
            <div className="ehud-lens-label">
              {lensTab === "system"
                ? "MAP"
                : lensTab === "display"
                  ? "SPATIAL"
                  : lensTab === "events"
                    ? "EVENTS"
                    : "SECURITY"}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="ehud-lens-sub">HOSTS {uniqueHosts}</div>
            <div className="ehud-lens-sub">AUTH M0</div>
          </div>
        </div>

        <div className="ehud-lens-content">
          {lensTab === "system" ? (
            <TacticalLensMap />
          ) : lensTab === "display" ? (
            <div style={{ width: "100%", display: "grid", gap: 10, padding: "0 14px" }}>
              <div className="aegis-mono" style={{ fontSize: 10, color: "#cfd5d0", textAlign: "center" }}>
                MOTION MODE: {snapshot.mode.toUpperCase()} · {snapshot.maxAngleDeg}° · GYRO: {snapshot.orientationStatus.toUpperCase()}
              </div>
              <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 6 }}>
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`aegis-btn ${snapshot.mode === m ? "aegis-btn-accent" : ""}`}
                    aria-pressed={snapshot.mode === m}
                    onClick={() => setMode(m)}
                  >
                    {m === "off" ? "FLAT" : m.toUpperCase()}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 6 }}>
                <button
                  type="button"
                  className="aegis-btn aegis-btn-accent"
                  onClick={() => {
                    void enableGyroFromUserGesture();
                  }}
                >
                  Enable Gyro
                </button>
                <button
                  type="button"
                  className="aegis-btn"
                  onClick={() => {
                    recalibrateGyro();
                  }}
                >
                  Recalibrate
                </button>
                <button type="button" className="aegis-btn" onClick={toggleTheme}>
                  Theme: {theme.toUpperCase()}
                </button>
              </div>
              <div style={{ textAlign: "center" }}>
                <Link href="/settings" className="aegis-mono" style={{ fontSize: 10, color: "var(--aegis-accent)" }}>
                  OPEN FULL SETTINGS →
                </Link>
              </div>
            </div>
          ) : lensTab === "events" ? (
            <div style={{ width: "100%", display: "grid", gap: 6, padding: "0 12px" }}>
              {bundle.events.slice(0, 4).map((evt) => (
                <div
                  key={evt.event_id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "5px 8px",
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.12)"
                  }}
                >
                  <SeverityBadge severity={evt.severity ?? "info"} />
                  <span
                    className="aegis-mono"
                    style={{ fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}
                  >
                    {evt.source} · {evt.action} [{evt.outcome}]
                  </span>
                </div>
              ))}
              <div style={{ textAlign: "center", marginTop: 4 }}>
                <Link href="/events" className="aegis-btn aegis-btn-accent">
                  Open Flat Event Log →
                </Link>
              </div>
            </div>
          ) : (
            <div className="aegis-mono" style={{ fontSize: 10.5, display: "grid", gap: 6, padding: "0 18px", color: "#d4dad4" }}>
              <div>AEGIS SECOPS PLATFORM · v0.1 M0/M1</div>
              <div>DATA SOURCE: SYNTHETIC DEMO FIXTURES ONLY</div>
              <div>RAW TELEMETRY: 401 FAIL-CLOSED (SEC-03)</div>
              <div>SUPABASE POSTGRES: 21 TABLES · RLS ENABLED</div>
              <div>MOTION PRIVACY: 100% LOCAL ON-DEVICE (UI-13)</div>
              <div>IPAD GYRO GATE: PENDING HARDWARE VERIFICATION</div>
            </div>
          )}
        </div>

        <div className="ehud-lens-bottom">
          <span>● {totalEvents} EVENTS</span>
          <span>{uniqueHosts} HOSTS</span>
          <span style={{ color: "var(--aegis-accent)", fontWeight: 800 }}>100%</span>
        </div>
      </DepthLayer>

      {/* LAYER +20px: LEFT CURVED WING — 4 Frosted-White Curved Trapezoid Buttons */}
      <DepthLayer preset="hud" zPx={20} className="ehud-left-wing">
        {LEFT_CURVED_TABS.map((tab, idx) => (
          <button
            key={tab.id}
            type="button"
            className={`ehud-left-tab ehud-left-tab-${idx + 1}`}
            aria-pressed={lensTab === tab.id}
            onClick={() => setLensTab(tab.id)}
          >
            <HudIcon name={tab.icon} size={20} />
            <span className="ehud-left-tab-label">{tab.label}</span>
          </button>
        ))}
      </DepthLayer>

      {/* LAYER +20px: RIGHT CURVED WING — 2x5 Frosted-White Curved Mini-Tile Grid (10 Modules) */}
      <DepthLayer preset="hud" zPx={20} className="ehud-right-wing">
        <div aria-label="Tactical menu tiles">
          {rightRows.map((pair, rowIdx) => (
            <div
              key={rowIdx}
              className={`ehud-right-row ehud-right-row-${rowIdx + 1}`}
              style={{ marginBottom: rowIdx < rightRows.length - 1 ? 7 : 0 }}
            >
              {pair.map((ws) => (
                <Link key={ws.code} href={ws.href} className="ehud-right-tile" title={`${ws.title} (${ws.milestone})`}>
                  <HudIcon name={ws.icon} size={18} />
                  <span className="ehud-right-tile-lbl">{ws.shortLabel}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>

        {/* 5 Segmented Mini Bars under Right Wing (Quick Spatial Mode + Theme Switcher) */}
        <div className="ehud-right-segments" role="group" aria-label="Quick spatial mode bars">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              className="ehud-seg-bar"
              aria-pressed={snapshot.mode === m}
              aria-label={`Set spatial mode ${m === "off" ? "FLAT" : m.toUpperCase()}`}
              title={`Spatial: ${m === "off" ? "FLAT" : m.toUpperCase()}`}
              onClick={() => setMode(m)}
            />
          ))}
          <button
            type="button"
            className="ehud-seg-bar"
            aria-pressed={theme === "light"}
            aria-label="Toggle light or dark theme"
            title={`Switch theme (current: ${theme})`}
            onClick={toggleTheme}
          />
        </div>
      </DepthLayer>

      {/* LAYER +30px: BOTTOM-LEFT — Red Circular Power/Flat Orb + Angled Operator Card */}
      <DepthLayer preset="hud" zPx={30} className="ehud-bottom-left">
        <button
          type="button"
          className="ehud-power-orb"
          title={snapshot.mode === "off" ? "Resume Auto Spatial Motion" : "Toggle Flat / Pause Spatial Motion"}
          aria-label={snapshot.mode === "off" ? "Resume spatial motion" : "Disable spatial motion"}
          onClick={() => setMode(snapshot.mode === "off" ? "auto" : "off")}
        >
          ⏻
        </button>

        <div className="ehud-operator-badge" aria-label="Operator profile status">
          <div className="ehud-badge-avatar" aria-hidden="true">AE</div>
          <div className="aegis-mono" style={{ lineHeight: 1.2 }}>
            <div style={{ fontSize: 11, fontWeight: 800 }}>AEGIS-01</div>
            <div style={{ fontSize: 9, color: "#9fa8a2" }}>SOC LAB · M1</div>
          </div>
          <div className="aegis-mono" style={{ textAlign: "right", lineHeight: 1.1, paddingLeft: 6, borderLeft: "1px solid rgba(255,255,255,0.16)" }}>
            <div style={{ fontSize: 14, fontWeight: 900, color: "var(--aegis-accent)" }}>04</div>
            <div style={{ fontSize: 7.5, color: "#9fa8a2" }}>TIER</div>
          </div>
        </div>
      </DepthLayer>

      {/* LAYER +32px: BOTTOM-CENTER — 2 Iconic Curved Signal-Yellow Action Tabs */}
      <DepthLayer preset="hud" zPx={32} className="ehud-bottom-yellow-tabs">
        <Link href="/events" className="ehud-yellow-tab ehud-yellow-tab-left">
          <HudIcon name="terminal" size={16} />
          <span>Event Log</span>
        </Link>
        <Link href="/settings" className="ehud-yellow-tab ehud-yellow-tab-right">
          <HudIcon name="sliders" size={16} />
          <span>Activity</span>
        </Link>
      </DepthLayer>

      {/* Bottom Centered Brand Wordmark & Footer Control Hint */}
      <div className="ehud-bottom-wordmark">
        <div className="ehud-wordmark-main">AEGIS</div>
        <div className="ehud-wordmark-sub">UNIFIED SECOPS INTERFACE</div>
      </div>

      <div className="ehud-footer-hint">
        PRESS ` FOR WATCH HUD / SIDE BUTTONS SWITCH CENTER LENS / DEMO FIXTURES ONLY
      </div>
    </SpatialStage>
  );
}
