"use client";

import { HudGlyph } from "./HudGlyph";

const tabs = [
  { id: "system", label: "System", icon: "radar", slot: 1 },
  { id: "events", label: "Events", icon: "shield", slot: 2 },
  { id: "display", label: "Display", icon: "sliders", slot: 3 },
  { id: "security", label: "About", icon: "layers", slot: 4 }
] as const;

export type CenterLensTab = (typeof tabs)[number]["id"];

export function HudLeftWing({
  activeTab,
  onSelectTab
}: {
  activeTab: CenterLensTab;
  onSelectTab: (tab: CenterLensTab) => void;
}) {
  return (
    <nav className="hud-left-wing" aria-label="Lens views">
      {tabs.map(({ id, label, icon, slot }) => (
        <button
          type="button"
          key={id}
          aria-controls="hud-lens"
          aria-pressed={activeTab === id}
          data-slot={slot}
          className={`hud-left-card hud-left-slot-${slot}`}
          onClick={() => onSelectTab(id)}
        >
          {/* Ghosted offset translucent acrylic back-plate (exact rightbutton_bg0N.png) */}
          <span className="hud-left-ghost" aria-hidden="true" />
          {/* Primary curved frosted glass plate (exact rightbutton_bg0N.png) */}
          <span className="hud-left-plate" aria-hidden="true" />
          {/* Glowing yellow hover/active bloom outline (exact aim_rightbutton_bg0N.png) */}
          <span className="hud-left-aim" aria-hidden="true" />
          {/* Foreground icon + label */}
          <span className="hud-left-content">
            <HudGlyph name={icon} />
            <span>{label}</span>
          </span>
          {id !== "display" && <i className="hud-pip" aria-hidden="true" />}
        </button>
      ))}
    </nav>
  );
}
