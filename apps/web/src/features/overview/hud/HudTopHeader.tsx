import { DepthLayer } from "@/components/spatial/DepthLayer";
import type { SpatialMode } from "@/components/spatial/InputArbiter";

interface HudTopHeaderProps {
  totalEvents: number;
  authFailures: number;
  clockTime: string;
  clockDate: string;
  spatialMode: SpatialMode;
}

/**
 * Component 2: Top arc elements — brand title + warning micro-stats (10:30),
 * rounded counter pill (12:45), and floating yellow-header clock widget (1:45).
 */
export function HudTopHeader({
  totalEvents,
  authFailures,
  clockTime,
  clockDate,
  spatialMode
}: HudTopHeaderProps) {
  return (
    <DepthLayer preset="hud" zPx={24} className="hud-full-layer">
      {/* Top-Left Brand + Micro Telemetry Stats */}
      <div className="hud-top-brand">
        <div className="hud-brand-word">AEGISHUD</div>
        <div className="hud-brand-sub">SYSTEM INTERFACE</div>
        <div className="hud-brand-stats">
          <div className="hud-brand-stat-line">
            <span style={{ color: "var(--aegis-sev-high)" }} aria-hidden="true">▲</span>
            <span>EVENTS {String(totalEvents).padStart(2, "0")} DEMO</span>
          </div>
          <div className="hud-brand-stat-line">
            <span style={{ color: "var(--aegis-sev-high)" }} aria-hidden="true">▲</span>
            <span>AUTH FAIL {String(authFailures).padStart(2, "0")}</span>
          </div>
        </div>
      </div>

      {/* Top-Center-Right Counter Pill */}
      <div className="hud-counter-pill" aria-label="Module count status">
        <span className="hud-counter-badge" aria-hidden="true">A</span>
        <span>{String(totalEvents).padStart(2, "0")} / 12</span>
      </div>

      {/* Top-Right Floating Dark Clock Card with Yellow Header Bar */}
      <div className="hud-clock-widget">
        <div className="hud-clock-bar">
          <span>{clockDate}</span>
          <span>UTC</span>
        </div>
        <div className="hud-clock-time-row">
          <span className="hud-clock-digits" aria-label="UTC operational clock">
            {clockTime}
          </span>
          <span className="aegis-mono" style={{ fontSize: 8.5, color: "var(--aegis-accent)", fontWeight: 700 }}>
            {spatialMode === "off" ? "FLAT" : spatialMode.toUpperCase()}
          </span>
        </div>
        <div className="hud-clock-sub">
          <span>DEMO FIXTURE</span>
          <span style={{ color: "#ff6b6b", fontWeight: 700 }}>● M0 FAIL-CLOSED</span>
        </div>
      </div>
    </DepthLayer>
  );
}
