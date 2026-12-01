"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HudIcon } from "@/components/security/HudIcons";
import { SeverityBadge } from "@/components/security/SeverityBadge";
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
  const { snapshot, setMode, enableGyroFromUserGesture, recalibrateGyro } = useSpatialInput();
  const [filter, setFilter] = useState<MenuFilter>("all");
  const [clockUtc, setClockUtc] = useState<string>("06:00:00");

  useEffect(() => {
    setClockUtc(formatUtcClock(new Date()));
    const timer = setInterval(() => {
      if (!document.hidden) {
        setClockUtc(formatUtcClock(new Date()));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const totalEvents = bundle.events.length;
  const authFailures = bundle.events.filter(
    (e) => e.category === "authentication" && e.outcome === "failure"
  ).length;
  const uniqueHosts = new Set(bundle.events.map((e) => e.host?.hostname).filter(Boolean)).size;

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

  const primaryTiles = visibleWorkspaces.filter((w) => w.tier === "primary");
  const secondaryTiles = visibleWorkspaces.filter((w) => w.tier === "secondary");
  const motionEnabled = snapshot.mode !== "off" && !snapshot.reducedMotion;

  return (
    <SpatialStage ariaLabel="AEGIS Endfield-inspired spatial command watch HUD">
      {/* Depth Layer 1 (-55px): Technical Grid & Frame */}
      <DepthLayer preset="background" zPx={-55} className="spatial-layer-bg" ariaHidden />

      {/* Depth Layer 2 (-26px): Large Transparent Concentric Orbital Rings */}
      <DepthLayer preset="grid" zPx={-26} className="spatial-orbital-backdrop" ariaHidden>
        <svg className="endfield-backdrop-svg" viewBox="0 0 600 600" fill="none">
          <circle cx="300" cy="300" r="282" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <circle
            cx="300"
            cy="300"
            r="254"
            stroke="var(--aegis-ring-stroke)"
            strokeWidth="1"
            strokeDasharray="6 10"
            className={motionEnabled ? "endfield-ring-spin" : undefined}
          />
          <circle
            cx="300"
            cy="300"
            r="212"
            stroke="var(--aegis-ring-accent)"
            strokeWidth="1.2"
            strokeDasharray="48 160 18 90"
            className={motionEnabled ? "endfield-ring-spin-rev" : undefined}
          />
          <circle cx="300" cy="300" r="168" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <line x1="12" y1="300" x2="588" y2="300" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <line x1="300" y1="12" x2="300" y2="588" stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
          <path d="M52 140 L84 140 M516 460 L548 460" stroke="var(--aegis-ring-accent)" strokeWidth="1.5" />
        </svg>
      </DepthLayer>

      {/* Depth Layer 3 & 4: Two-Zone Endfield Watch Command Layout */}
      <div className="endfield-command-layout">
        {/* LEFT ZONE: Translucent Circular Watch Hub + 6 Orbiting Menu Buttons */}
        <DepthLayer preset="hud" zPx={24} className="endfield-orbital-hub">
          <div className="endfield-dial-stage" aria-label="Orbital circular command menu">
            <div className="endfield-outer-circle" aria-hidden="true" />
            <div className="endfield-mid-circle" aria-hidden="true" />

            {/* Core Translucent Glass Circle */}
            <div className="endfield-core-circle">
              <span className="endfield-core-tag">AEGIS // WATCH HUD</span>
              <div className="endfield-core-clock" aria-label="UTC operational clock">
                {clockUtc}
              </div>
              <div className="aegis-mono" style={{ fontSize: 10, color: "var(--aegis-ink-muted)", marginTop: 2 }}>
                UTC · DEMO FIXTURE
              </div>

              <div className="endfield-core-stats">
                <div>
                  <span className="endfield-core-stat-val">{String(totalEvents).padStart(2, "0")}</span>
                  <span className="endfield-core-stat-lbl">Events</span>
                </div>
                <div>
                  <span className="endfield-core-stat-val" style={{ color: "var(--aegis-sev-high)" }}>
                    {String(authFailures).padStart(2, "0")}
                  </span>
                  <span className="endfield-core-stat-lbl">Auth Fail</span>
                </div>
                <div>
                  <span className="endfield-core-stat-val">{String(uniqueHosts).padStart(2, "0")}</span>
                  <span className="endfield-core-stat-lbl">Hosts</span>
                </div>
              </div>
            </div>

            {/* 6 Translucent Circular Orbital Quick-Menu Nodes */}
            {orbitNodes.map((node) => (
              <Link
                key={node.code}
                href={node.href}
                className={`endfield-orbit-node orbit-pos-${node.orbitSlot}`}
                title={`${node.title} (${node.milestone})`}
                aria-label={`${node.title} workspace`}
              >
                <HudIcon name={node.icon} size={17} />
                <span className="endfield-orbit-node-label">{node.shortLabel}</span>
              </Link>
            ))}
          </div>

          {/* Translucent Spatial Motion Control Pill */}
          <section className="endfield-motion-pill" aria-label="Quick spatial motion controls">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span className="aegis-mono" style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
                SPATIAL ENGINE // {snapshot.mode.toUpperCase()} ({snapshot.maxAngleDeg}°)
              </span>
              <span className="aegis-nav-badge">{snapshot.activeSource.toUpperCase()}</span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {MODES.map((m) => {
                const active = snapshot.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`aegis-btn ${active ? "aegis-btn-accent" : ""}`}
                    aria-pressed={active}
                    onClick={() => setMode(m.id)}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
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
              <Link href="/settings" className="aegis-btn">
                Full Settings
              </Link>
            </div>

            <div className="aegis-mono" style={{ fontSize: 10.5, color: "var(--aegis-ink-muted)", lineHeight: 1.4 }}>
              GYRO: {snapshot.orientationStatus.toUpperCase()} — {snapshot.orientationDetail}
            </div>
          </section>
        </DepthLayer>

        {/* RIGHT ZONE: Complete 12-Module Translucent Menu Matrix + Live Fixture Strip */}
        <DepthLayer preset="workspace" zPx={10} className="endfield-menu-zone">
          <div className="endfield-zone-header">
            <div>
              <div className="aegis-mono" style={{ fontSize: 10.5, color: "var(--aegis-accent)", letterSpacing: "0.12em" }}>
                UNIFIED OPERATIONS MATRIX // 12 MODULES
              </div>
              <h1 className="aegis-mono" style={{ margin: "2px 0 0", fontSize: 18, fontWeight: 800, letterSpacing: "0.06em" }}>
                TACTICAL COMMAND MENU
              </h1>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }} role="group" aria-label="Filter menu modules">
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
                  className={`aegis-btn ${filter === tab.id ? "aegis-btn-accent" : ""}`}
                  aria-pressed={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {primaryTiles.length > 0 ? (
            <div className="endfield-menu-grid-primary" aria-label="Primary operational modules">
              {primaryTiles.map((ws) => (
                <Link key={ws.code} href={ws.href} className="endfield-menu-tile">
                  <div className="endfield-tile-top">
                    <div>
                      <div className="endfield-tile-code">{`${ws.code} // ${ws.priority}`}</div>
                      <h2 className="endfield-tile-name">{ws.title}</h2>
                      <p className="endfield-tile-desc">{ws.subtitle}</p>
                    </div>
                    <span className="endfield-tile-circle-icon">
                      <HudIcon name={ws.icon} size={18} />
                    </span>
                  </div>
                  <div className="endfield-tile-meta">
                    <span>
                      <span
                        className="endfield-status-dot"
                        style={{
                          background:
                            ws.status === "ACTIVE" ? "var(--aegis-status-ok)" : "var(--aegis-ink-muted)"
                        }}
                      />
                      {ws.status === "ACTIVE" ? "READY · DEMO" : `SCHEDULED ${ws.milestone}`}
                    </span>
                    <span>OPEN →</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : null}

          {secondaryTiles.length > 0 ? (
            <div className="endfield-menu-grid-secondary" aria-label="Extended tactical modules">
              {secondaryTiles.map((ws) => (
                <Link
                  key={ws.code}
                  href={ws.href}
                  className="endfield-menu-tile endfield-menu-tile-compact"
                >
                  <div className="endfield-tile-top">
                    <div>
                      <div className="endfield-tile-code">{ws.code}</div>
                      <h2 className="endfield-tile-name" style={{ fontSize: 12 }}>
                        {ws.title}
                      </h2>
                    </div>
                    <span className="endfield-tile-circle-icon" style={{ width: 32, height: 32 }}>
                      <HudIcon name={ws.icon} size={15} />
                    </span>
                  </div>
                  <div className="endfield-tile-meta">
                    <span>{ws.priority} · {ws.milestone}</span>
                    <span>{ws.status === "ACTIVE" ? "LIVE" : "SPEC"}</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : null}

          {/* Live Synthetic Telemetry Stream Preview */}
          <section className="endfield-feed-strip" aria-label="Recent synthetic telemetry preview">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
              <span className="aegis-mono" style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
                RECENT SYNTHETIC SIGNALS (DEMO_ONLY=TRUE · ALERT != COMPROMISE)
              </span>
              <Link href="/events" className="aegis-btn aegis-btn-accent">
                Inspect Flat Log →
              </Link>
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              {bundle.events.slice(0, 3).map((evt) => (
                <div
                  key={evt.event_id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "auto minmax(0, 1fr) auto",
                    gap: 10,
                    alignItems: "center",
                    padding: "7px 10px",
                    background: "var(--aegis-glass-circle)",
                    border: "1px solid var(--aegis-border-hairline)"
                  }}
                >
                  <SeverityBadge severity={evt.severity ?? "info"} />
                  <div className="aegis-mono" style={{ fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {evt.source} :: {evt.action} [{evt.outcome}] · {evt.host?.hostname} · {evt.actor?.user}
                  </div>
                  <span className="aegis-mono" style={{ fontSize: 10.5, color: "var(--aegis-ink-muted)" }}>
                    {evt.observed_at.slice(11, 19)}Z
                  </span>
                </div>
              ))}
            </div>
          </section>
        </DepthLayer>
      </div>
    </SpatialStage>
  );
}
