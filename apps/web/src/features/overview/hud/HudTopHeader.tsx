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
 * Component 2: Top arc instruments — AEGISHUD title + amber micro-gauge bars (10:30),
 * rounded status pill (12:45), and floating yellow-header clock card with signal meter (1:45).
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
      {/* Top-Left Brand + Micro Telemetry Gauges (matching DISK / RAM bars) */}
      <div className="hud-top-brand">
        <div className="hud-brand-word">AEGISHUD</div>
        <div className="hud-brand-sub">SYSTEM INTERFACE</div>
        <div className="hud-brand-stats">
          <div className="hud-brand-stat-line">
            <span style={{ color: "var(--aegis-sev-high)" }} aria-hidden="true">▲</span>
            <span>EVENTS {String(totalEvents).padStart(2, "0")} DEMO</span>
            <span className="hud-micro-bar" aria-hidden="true">
              <span className="hud-micro-bar-fill" style={{ width: "68%" }} />
            </span>
          </div>
          <div className="hud-brand-stat-line">
            <span style={{ color: "var(--aegis-sev-high)" }} aria-hidden="true">▲</span>
            <span>AUTH FAIL {String(authFailures).padStart(2, "0")} ({failPct}%)</span>
            <span className="hud-micro-bar" aria-hidden="true">
              <span className="hud-micro-bar-fill hud-micro-bar-warn" style={{ width: `${failPct}%` }} />
            </span>
          </div>
        </div>
      </div>

      {/* Top-Center-Right Counter Pill (matching 920 / 360) */}
      <div className="hud-counter-pill" aria-label="Module count status">
        <span className="hud-counter-badge" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none">
            <path d="M8 2L13 5V11L8 14L3 11V5L8 2Z" stroke="#151819" strokeWidth="1.6" />
            <circle cx="8" cy="8" r="2" fill="#151819" />
          </svg>
        </span>
        <span>{String(totalEvents).padStart(2, "0")} / 12</span>
      </div>

      {/* Top-Right Floating Dark Clock Card with Yellow Top Bar & Vertical Signal Meter */}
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
            <span style={{ height: 12, background: "var(--aegis-accent)" }} />
            <span style={{ height: 9, background: "rgba(245,245,240,0.65)" }} />
            <span style={{ height: 13, background: "rgba(245,245,240,0.45)" }} />
            <span style={{ height: 7, background: "rgba(245,245,240,0.3)" }} />
            <span style={{ height: 10, background: "rgba(245,245,240,0.22)" }} />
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
