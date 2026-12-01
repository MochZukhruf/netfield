import Link from "next/link";
import { HudGlyph } from "./HudGlyph";
import type { CenterLensTab } from "./HudLeftWing";

interface HudTopHeaderProps {
  totalEvents: number;
  authFailures: number;
  uniqueHosts: number;
  onSelectTab: (tab: CenterLensTab) => void;
}

export function HudTopHeader({ totalEvents, authFailures, uniqueHosts, onSelectTab }: HudTopHeaderProps) {
  return (
    <header className="hud-header">
      <nav className="hud-shortcuts" aria-label="Console shortcuts">
        <Link href="/settings" className="hud-shortcut hud-gear" aria-label="Console settings"><HudGlyph name="settings" /></Link>
        <button className="hud-shortcut" onClick={() => onSelectTab("events")} aria-label="View event feed"><HudGlyph name="mail" /><i className="hud-pip" aria-hidden="true"/></button>
        <button className="hud-shortcut" onClick={() => onSelectTab("security")} aria-label="View security information"><HudGlyph name="warning" /></button>
      </nav>
      <div className="hud-location">NETFIELD <b>/</b> SECTOR 01</div>
      <div className="hud-counts" aria-label="Synthetic event and host counts">
        <span><HudGlyph name="layers" /> {String(totalEvents).padStart(2,"0")} <small>events</small></span>
        <span><HudGlyph name="nodes" /> {String(uniqueHosts).padStart(2,"0")} <small>hosts</small></span>
      </div>
      <button className="hud-auth" onClick={() => onSelectTab("events")}>
        <HudGlyph name="shield" /> {authFailures}<small>/{totalEvents} auth failures</small> <b aria-hidden="true">+</b>
      </button>
      <Link className="hud-bulletin" href="/events" aria-label="Open field bulletin in the event workspace">
        <i className="hud-bulletin-tag">FIELD BULLETIN <span>▾</span></i>
        <span className="hud-bulletin-cover">
          <span className="hud-bulletin-type">Signal<br/>report<span className="hud-print-bars" aria-hidden="true"/></span>
        </span>
        <span className="hud-bulletin-track" aria-hidden="true"/>
      </Link>
    </header>
  );
}
