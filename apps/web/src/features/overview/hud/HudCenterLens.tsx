"use client";

import Link from "next/link";
import { SeverityBadge } from "@/components/security/SeverityBadge";
import type { AegisTheme } from "@/components/security/ThemeProvider";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import type { MotionControllerSnapshot } from "@/components/spatial/MotionController";
import { TacticalLensMap } from "@/features/overview/TacticalLensMap";
import type { EventEnvelope } from "@/lib/eventSchema";
import type { CenterLensTab } from "./HudLeftWing";

const MODES: SpatialMode[] = ["auto", "cursor", "gyro", "off"];

interface HudCenterLensProps {
  activeTab: CenterLensTab;
  events: EventEnvelope[];
  uniqueHosts: number;
  snapshot: MotionControllerSnapshot;
  theme: AegisTheme;
  onSelectMode: (mode: SpatialMode) => void;
  onEnableGyro: () => void;
  onRecalibrate: () => void;
  onToggleTheme: () => void;
}

/**
 * Component 6: Center Circular Tactical Lens (420px diameter) with inner dotted radar rings,
 * properly inset non-clipped header, and dynamic views controlled by the Left Curved Wing.
 */
export function HudCenterLens({
  activeTab,
  events,
  uniqueHosts,
  snapshot,
  theme,
  onSelectMode,
  onEnableGyro,
  onRecalibrate,
  onToggleTheme
}: HudCenterLensProps) {
  const title =
    activeTab === "system"
      ? "MAP"
      : activeTab === "display"
        ? "SPATIAL"
        : activeTab === "events"
          ? "EVENTS"
          : "SECURITY";

  return (
    <DepthLayer preset="workspace" zPx={0} className="hud-center-lens">
      {/* Subtle concentric radar & dot rings inside the circular lens */}
      <svg
        viewBox="0 0 420 420"
        fill="none"
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      >
        <circle cx="210" cy="210" r="184" stroke="rgba(245,245,240,0.1)" strokeWidth="1" strokeDasharray="2 8" />
        <circle cx="210" cy="210" r="134" stroke="rgba(245,245,240,0.08)" strokeWidth="1" strokeDasharray="3 10" />
        <line x1="26" y1="210" x2="394" y2="210" stroke="rgba(245,245,240,0.06)" strokeWidth="1" />
        <line x1="210" y1="26" x2="210" y2="394" stroke="rgba(245,245,240,0.06)" strokeWidth="1" />
      </svg>

      <div className="hud-lens-inner">
        <div className="hud-lens-header">
          <div>
            <div className="hud-lens-eyebrow">AEGIS // SECTOR</div>
            <div className="hud-lens-title">{title}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="hud-lens-eyebrow">HOSTS {uniqueHosts}</div>
            <div className="hud-lens-eyebrow">AUTH M0</div>
          </div>
        </div>

        <div className="hud-lens-body">
          {activeTab === "system" ? (
            <TacticalLensMap />
          ) : activeTab === "display" ? (
            <div style={{ width: "100%", display: "grid", gap: 10 }}>
              <div className="aegis-mono" style={{ fontSize: 10, color: "#cfd5d0", textAlign: "center" }}>
                MODE: {snapshot.mode.toUpperCase()} · {snapshot.maxAngleDeg}° · GYRO: {snapshot.orientationStatus.toUpperCase()}
              </div>
              <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 6 }}>
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`aegis-btn ${snapshot.mode === m ? "aegis-btn-accent" : ""}`}
                    aria-pressed={snapshot.mode === m}
                    onClick={() => onSelectMode(m)}
                  >
                    {m === "off" ? "FLAT" : m.toUpperCase()}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 6 }}>
                <button type="button" className="aegis-btn aegis-btn-accent" onClick={onEnableGyro}>
                  Enable Gyro
                </button>
                <button type="button" className="aegis-btn" onClick={onRecalibrate}>
                  Recalibrate
                </button>
                <button type="button" className="aegis-btn" onClick={onToggleTheme}>
                  Theme: {theme.toUpperCase()}
                </button>
              </div>
              <div style={{ textAlign: "center" }}>
                <Link href="/settings" className="aegis-mono" style={{ fontSize: 10, color: "var(--aegis-accent)" }}>
                  OPEN FULL SETTINGS →
                </Link>
              </div>
            </div>
          ) : activeTab === "events" ? (
            <div style={{ width: "100%", display: "grid", gap: 6 }}>
              {events.slice(0, 4).map((evt) => (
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
            <div className="aegis-mono" style={{ fontSize: 10, display: "grid", gap: 5, color: "#d4dad4" }}>
              <div>AEGIS SECOPS PLATFORM · v0.1 M0/M1</div>
              <div>DATA: SYNTHETIC DEMO FIXTURES ONLY</div>
              <div>RAW ENDPOINT: 401 FAIL-CLOSED (SEC-03)</div>
              <div>SUPABASE POSTGRES: 21 TABLES · RLS ON</div>
              <div>MOTION PRIVACY: LOCAL ONLY (UI-13)</div>
              <div>IPAD GYRO GATE: PENDING HARDWARE TEST</div>
            </div>
          )}
        </div>

        <div className="hud-lens-footer">
          <span>● {events.length} EVENTS</span>
          <span>{uniqueHosts} HOSTS</span>
          <span style={{ color: "var(--aegis-accent)", fontWeight: 800 }}>100%</span>
        </div>
      </div>
    </DepthLayer>
  );
}
