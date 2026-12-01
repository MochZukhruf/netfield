import Link from "next/link";
import { HudGlyph } from "./HudGlyph";

export function HudBottomArc() {
  return (
    <>
      <div className="hud-profile" aria-label="Operator profile status">
        <span className="hud-portrait" aria-hidden="true"/>
        <div className="hud-profile-details">
          <strong>Lab Operator</strong>
          <div className="hud-profile-level"><b>01</b><span>Access profile<br/><em>Demo analyst</em></span></div>
          <small>UID: AEGIS-LAB-01</small>
        </div>
        <span className="hud-profile-mark" aria-hidden="true">❯❯</span>
      </div>
      <nav className="hud-gold" aria-label="Bottom quick action arc">
        <Link href="/events" aria-label="Event Log"><HudGlyph name="workflow" /><span>Event Log</span></Link>
        <Link href="/settings" aria-label="Activity"><HudGlyph name="activity" /><span>Activity</span></Link>
      </nav>
      <div className="hud-wordmark" aria-hidden="true">AEGIS</div>
    </>
  );
}
