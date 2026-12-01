"use client";

import { HudGlyph } from "./HudGlyph";

const tabs = [
  { id: "system", label: "System", icon: "radar" },
  { id: "events", label: "Events", icon: "shield" },
  { id: "display", label: "Display", icon: "sliders" },
  { id: "security", label: "About", icon: "layers" }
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
      {tabs.map(({ id, label, icon }) => (
        <button
          type="button"
          key={id}
          aria-controls="hud-lens"
          aria-pressed={activeTab === id}
          className="hud-glass hud-left-card"
          onClick={() => onSelectTab(id)}
        >
          <span className="hud-card-face">
            <span className="hud-card-inner">
              <HudGlyph name={icon} />
              <span>{label}</span>
            </span>
          </span>
          {id !== "display" && <i className="hud-pip" aria-hidden="true" />}
        </button>
      ))}
    </nav>
  );
}
