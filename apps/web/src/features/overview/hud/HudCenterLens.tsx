import Link from "next/link";
import { SeverityBadge } from "@/components/security/SeverityBadge";
import type { AegisTheme } from "@/components/security/ThemeProvider";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import type { MotionControllerSnapshot } from "@/components/spatial/MotionController";
import { TacticalLensMap } from "@/features/overview/TacticalLensMap";
import type { EventEnvelope } from "@/lib/eventSchema";
import type { CenterLensTab } from "./HudLeftWing";

const MODES: SpatialMode[] = ["auto", "cursor", "gyro", "off"];

interface HudCenterLensProps {
  activeTab: CenterLensTab;
  events: EventEnvelope[];
  snapshot: MotionControllerSnapshot;
  theme: AegisTheme;
  onSelectMode: (mode: SpatialMode) => void;
  onEnableGyro: () => void;
  onRecalibrate: () => void;
  onToggleTheme: () => void;
  onOpenModule?: (href: string) => void;
}

export function HudCenterLens({
  activeTab,
  events,
  snapshot,
  theme,
  onSelectMode,
  onEnableGyro,
  onRecalibrate,
  onToggleTheme,
  onOpenModule
}: HudCenterLensProps) {
  const handleLinkClick = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (
      onOpenModule &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      event.button === 0
    ) {
      event.preventDefault();
      onOpenModule(href);
    }
  };
  return (
    <section className="hud-lens" id="hud-lens" aria-label="Tactical lens" data-view={activeTab}>
      <TacticalLensMap />
      {activeTab !== "system" && (
        <div className="hud-pane">
          <h2>{activeTab === "events" ? "Event feed" : activeTab === "display" ? "Display" : "About AEGIS"}</h2>
          {activeTab === "display" && (
            <>
              <p>
                {snapshot.mode.toUpperCase()} · {snapshot.maxAngleDeg}° · Sensor {snapshot.orientationStatus}
              </p>
              <div className="hud-pane-actions">
                {MODES.map((mode) => (
                  <button key={mode} aria-pressed={snapshot.mode === mode} onClick={() => onSelectMode(mode)}>
                    {mode === "off" ? "Flat" : mode}
                  </button>
                ))}
              </div>
              <div className="hud-pane-actions">
                <button onClick={onEnableGyro}>Enable Gyro</button>
                <button onClick={onRecalibrate}>Recalibrate</button>
                <button onClick={onToggleTheme}>Theme · {theme}</button>
              </div>
              <Link href="/settings" onClick={(e) => handleLinkClick(e, "/settings")}>
                Full settings ↗
              </Link>
            </>
          )}
          {activeTab === "events" && (
            <>
              <ul>
                {events.slice(0, 4).map((event) => (
                  <li key={event.event_id}>
                    <SeverityBadge severity={event.severity ?? "info"} />
                    <span>
                      {event.action} · {event.outcome}
                    </span>
                  </li>
                ))}
              </ul>
              <Link href="/events" onClick={(e) => handleLinkClick(e, "/events")}>
                Open Flat Event Log ↗
              </Link>
            </>
          )}
          {activeTab === "security" && (
            <>
              <p>AEGIS connects endpoint events, detections, and investigations in one analyst console.</p>
              <dl>
                <div>
                  <dt>Environment</dt>
                  <dd>Synthetic lab</dd>
                </div>
                <div>
                  <dt>Raw telemetry</dt>
                  <dd>Restricted</dd>
                </div>
                <div>
                  <dt>Motion input</dt>
                  <dd>On-device only</dd>
                </div>
              </dl>
            </>
          )}
        </div>
      )}
    </section>
  );
}
