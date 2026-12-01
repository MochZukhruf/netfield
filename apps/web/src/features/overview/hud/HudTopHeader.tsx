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
 * Component 2: Top arc instruments — AEGISHUD title + angled dark hazard-strip warning pills (10:30),
 * rounded status orb pill (12:45), and floating yellow-header clock card with signal meter (1:45).
 */
export function HudTopHeader({
  totalEvents,
  authFailures,
  clockTime,
  clockDate,
  spatialMode
}: HudTopHeaderProps) {
  const failPct = totalEvents > 0 ? Math.min(100, Math.round((authFailures / totalEvents) * 100)) : 0;

  return (
    <DepthLayer preset="hud" zPx={36} className="hud-full-layer">
      {/* Top-Left Brand + Dark Hazard-Strip Warning Pills (exact reference top-left) */}
      <div className="hud-top-brand">
        <div className="hud-brand-word">AEGISHUD</div>
        <div className="hud-brand-sub">SYSTEM INTERFACE</div>
        <div className="hud-hazard-stack">
          <div className="hud-hazard-pill">
            <span style={{ color: "#ff9c42" }} aria-hidden="true">▲</span>
            <span>EVENTS {String(totalEvents).padStart(2, "0")} DEMO</span>
            <span className="hud-hazard-x" aria-hidden="true">×</span>
          </div>
          <div className="hud-hazard-pill">
            <span style={{ color: "#ff9c42" }} aria-hidden="true">▲</span>
            <span>AUTH FAIL {failPct}% PRESSURE</span>
            <span className="hud-hazard-x" aria-hidden="true">×</span>
          </div>
        </div>
      </div>

      {/* Top-Center-Right Counter Pill (matching 360 / 360) */}
      <div className="hud-counter-pill" aria-label="Module count status">
        <span className="hud-counter-badge" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="13" height="13" fill="none">
            <path d="M9.5 1.5L4 9h4l-1.5 5.5L12 7H8l1.5-5.5z" fill="#151819" />
          </svg>
        </span>
        <span>{String(totalEvents).padStart(2, "0")} / 12</span>
      </div>

      {/* Top-Right Floating Dark Clock Card with Yellow Top Bar & Signal Equalizer */}
      <div className="hud-clock-widget">
        <div className="hud-clock-bar">
          <span>{clockDate}</span>
          <span>UTC</span>
        </div>
        <div className="hud-clock-time-row">
          <span className="hud-clock-digits" aria-label="UTC operational clock">
            {clockTime}
          </span>
          <div className="hud-signal-bars" aria-hidden="true">
            <span style={{ height: 13, background: "var(--aegis-accent)" }} />
            <span style={{ height: 9, background: "rgba(245,245,240,0.68)" }} />
            <span style={{ height: 14, background: "rgba(245,245,240,0.48)" }} />
            <span style={{ height: 7, background: "rgba(245,245,240,0.32)" }} />
            <span style={{ height: 11, background: "rgba(245,245,240,0.22)" }} />
          </div>
        </div>
        <div className="hud-clock-divider" aria-hidden="true" />
        <div className="hud-clock-sub">
          <span>SOC · {spatialMode === "off" ? "FLAT" : spatialMode.toUpperCase()}</span>
          <span style={{ color: "#ff6b6b", fontWeight: 700 }}>● DEMO MODE</span>
        </div>
      </div>
    </DepthLayer>
  );
}
