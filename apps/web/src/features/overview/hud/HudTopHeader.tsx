import Link from "next/link";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import { HudGlyph } from "./HudGlyph";
import type { CenterLensTab } from "./HudLeftWing";

interface HudTopHeaderProps {
  totalEvents: number;
  authFailures: number;
  uniqueHosts: number;
  clockTime: string;
  clockDate: string;
  spatialMode: SpatialMode;
  onSelectTab: (tab: CenterLensTab) => void;
}

export function HudTopHeader({
  totalEvents,
  authFailures,
  uniqueHosts,
  clockTime,
  clockDate,
  spatialMode,
  onSelectTab
}: HudTopHeaderProps) {
  return (
    <header className="hud-header">
      <nav className="hud-shortcuts" aria-label="Console shortcuts">
        <Link href="/settings" className="hud-shortcut hud-gear" aria-label="Console settings">
          <HudGlyph name="settings" />
        </Link>
        <button className="hud-shortcut" onClick={() => onSelectTab("events")} aria-label="View event feed">
          <HudGlyph name="mail" />
          <i className="hud-pip" aria-hidden="true" />
        </button>
        <button className="hud-shortcut" onClick={() => onSelectTab("security")} aria-label="View security information">
          <HudGlyph name="warning" />
        </button>
      </nav>

      <div className="hud-location">
        AEGISHUD <b>/</b> SECTOR 01
      </div>

      <div className="hud-counts" aria-label="Synthetic event and host counts">
        <span>
          <HudGlyph name="layers" /> {String(totalEvents).padStart(2, "0")} <small>events</small>
        </span>
        <span>
          <HudGlyph name="nodes" /> {String(uniqueHosts).padStart(2, "0")} <small>hosts</small>
        </span>
      </div>

      <button className="hud-auth" onClick={() => onSelectTab("events")}>
        <HudGlyph name="shield" /> {authFailures}
        <small>/{totalEvents} auth fail</small> <b aria-hidden="true">+</b>
      </button>

      {/* Top-Right Live UTC Clock Widget (Replaces Signal Report) */}
      <div className="hud-clock-card" role="region" aria-label="Operational clock">
        <div className="hud-clock-datebar">
          <span>{clockDate}</span>
          <span>UTC</span>
        </div>
        <div className="hud-clock-row">
          <time className="hud-clock-digits" aria-label="UTC operational clock">
            {clockTime}
          </time>
          <div className="hud-clock-eq" aria-hidden="true">
            <span style={{ height: "92%", background: "var(--signal)" }} />
            <span style={{ height: "62%", background: "rgba(244,243,237,0.72)" }} />
            <span style={{ height: "100%", background: "rgba(244,243,237,0.52)" }} />
            <span style={{ height: "48%", background: "rgba(244,243,237,0.34)" }} />
            <span style={{ height: "76%", background: "rgba(244,243,237,0.24)" }} />
          </div>
        </div>
        <div className="hud-clock-sep" aria-hidden="true" />
        <div className="hud-clock-meta">
          <span>SOC · {spatialMode === "off" ? "FLAT" : spatialMode.toUpperCase()}</span>
          <span className="hud-clock-dot">● DEMO MODE</span>
        </div>
      </div>
    </header>
  );
}
