"use client";

import Link from "next/link";
import { SeverityBadge } from "@/components/security/SeverityBadge";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import { MotionSettings } from "@/components/spatial/MotionSettings";
import { SpatialStage } from "@/components/spatial/SpatialStage";
import { useSpatialInput } from "@/components/spatial/SpatialProvider";
import { getDemoFixtureBundle } from "@/lib/eventSchema";

export function OverviewHud() {
  const bundle = getDemoFixtureBundle();
  const { snapshot } = useSpatialInput();

  const totalEvents = bundle.events.length;
  const authFailures = bundle.events.filter(
    (e) => e.category === "authentication" && e.outcome === "failure"
  ).length;
  const uniqueHosts = new Set(bundle.events.map((e) => e.host?.hostname).filter(Boolean)).size;
  const highSeverityCount = bundle.events.filter(
    (e) => e.severity === "high" || e.severity === "critical"
  ).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <SpatialStage ariaLabel="AEGIS spatial overview HUD">
        <DepthLayer preset="background" className="spatial-layer-bg" ariaHidden />

        <div className="spatial-grid">
          <DepthLayer preset="hud" className="col-span-3">
            <div className="aegis-panel aegis-panel-clipped">
              <div className="aegis-panel-header">
                <h2 className="aegis-panel-title">Fixture Events</h2>
                <span className="aegis-nav-badge">DEMO</span>
              </div>
              <div className="aegis-panel-body">
                <div className="aegis-mono" style={{ fontSize: 28, fontWeight: 800 }}>
                  {totalEvents}
                </div>
                <div style={{ fontSize: 12, color: "var(--aegis-ink-muted)" }}>
                  Schema v{bundle.schema_version} validated records
                </div>
              </div>
            </div>
          </DepthLayer>

          <DepthLayer preset="hud" className="col-span-3">
            <div className="aegis-panel aegis-panel-clipped">
              <div className="aegis-panel-header">
                <h2 className="aegis-panel-title">Auth Failures</h2>
                <span className="aegis-nav-badge">DET-01</span>
              </div>
              <div className="aegis-panel-body">
                <div className="aegis-mono" style={{ fontSize: 28, fontWeight: 800, color: "var(--aegis-sev-high)" }}>
                  {authFailures}
                </div>
                <div style={{ fontSize: 12, color: "var(--aegis-ink-muted)" }}>
                  Synthetic Win 4625 + Linux SSH
                </div>
              </div>
            </div>
          </DepthLayer>

          <DepthLayer preset="hud" className="col-span-3">
            <div className="aegis-panel aegis-panel-clipped">
              <div className="aegis-panel-header">
                <h2 className="aegis-panel-title">Fixture Assets</h2>
                <span className="aegis-nav-badge">LAB</span>
              </div>
              <div className="aegis-panel-body">
                <div className="aegis-mono" style={{ fontSize: 28, fontWeight: 800 }}>
                  {uniqueHosts}
                </div>
                <div style={{ fontSize: 12, color: "var(--aegis-ink-muted)" }}>
                  Windows + Linux synthetic hosts
                </div>
              </div>
            </div>
          </DepthLayer>

          <DepthLayer preset="hud" className="col-span-3">
            <div className="aegis-panel aegis-panel-clipped">
              <div className="aegis-panel-header">
                <h2 className="aegis-panel-title">High Severity</h2>
                <span className="aegis-nav-badge">TRIAGE</span>
              </div>
              <div className="aegis-panel-body">
                <div className="aegis-mono" style={{ fontSize: 28, fontWeight: 800, color: "var(--aegis-accent)" }}>
                  {highSeverityCount}
                </div>
                <div style={{ fontSize: 12, color: "var(--aegis-ink-muted)" }}>
                  Alert != confirmed compromise
                </div>
              </div>
            </div>
          </DepthLayer>

          <DepthLayer preset="workspace" className="col-span-8">
            <div className="aegis-panel">
              <div className="aegis-panel-header">
                <h2 className="aegis-panel-title">Synthetic Telemetry Stream (Demo Fixture Preview)</h2>
                <Link href="/events" className="aegis-btn aegis-btn-accent">
                  Open Flat Event Log
                </Link>
              </div>
              <div className="aegis-panel-body" style={{ display: "grid", gap: 8 }}>
                {bundle.events.slice(0, 5).map((evt) => (
                  <div
                    key={evt.event_id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "auto minmax(0, 1fr) auto",
                      gap: 10,
                      alignItems: "center",
                      padding: "8px 10px",
                      background: "var(--aegis-bg-subtle)",
                      border: "1px solid var(--aegis-border-hairline)"
                    }}
                  >
                    <SeverityBadge severity={evt.severity ?? "info"} />
                    <div style={{ minWidth: 0 }}>
                      <div className="aegis-mono" style={{ fontSize: 12, fontWeight: 700 }}>
                        {evt.source} :: {evt.action} ({evt.outcome})
                      </div>
                      <div style={{ fontSize: 12, color: "var(--aegis-ink-secondary)" }}>
                        host={evt.host?.hostname ?? "unknown"} · user={evt.actor?.user ?? "n/a"} · ip={evt.network?.source_ip ?? "n/a"}
                      </div>
                    </div>
                    <span className="aegis-mono" style={{ fontSize: 11, color: "var(--aegis-ink-muted)" }}>
                      {evt.observed_at.slice(11, 19)}Z
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </DepthLayer>

          <DepthLayer preset="workspace" className="col-span-4">
            <div className="aegis-panel">
              <div className="aegis-panel-header">
                <h2 className="aegis-panel-title">Spatial Engine Telemetry</h2>
                <span className="aegis-nav-badge">{snapshot.mode.toUpperCase()}</span>
              </div>
              <div className="aegis-panel-body aegis-mono" style={{ fontSize: 12, display: "grid", gap: 8 }}>
                <div>SOURCE: {snapshot.activeSource.toUpperCase()}</div>
                <div>MAX AMPLITUDE: {snapshot.maxAngleDeg}°</div>
                <div>REDUCED MOTION: {snapshot.reducedMotion ? "YES (FLAT)" : "NO"}</div>
                <div>GYRO STATE: {snapshot.orientationStatus.toUpperCase()}</div>
                <div style={{ color: "var(--aegis-ink-muted)", lineHeight: 1.45 }}>
                  Move pointer across this stage for smooth CSS 3D depth. Pointer leave resets neutral.
                  Analytical tables stay strictly flat in /events (UI-08).
                </div>
              </div>
            </div>
          </DepthLayer>
        </div>
      </SpatialStage>

      <MotionSettings />
    </div>
  );
}
