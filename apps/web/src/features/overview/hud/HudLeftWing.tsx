"use client";

import { HudGlyph } from "./HudGlyph";

const tabs = [
  { id: "system", label: "System", icon: "radar", slot: 1 },
  { id: "display", label: "Display", icon: "sliders", slot: 2 },
  { id: "events", label: "Events", icon: "shield", slot: 3 },
  { id: "security", label: "About", icon: "layers", slot: 4 }
] as const;

export type CenterLensTab = (typeof tabs)[number]["id"];

/**
 * Exact 1:1 LeftBottomNode01 4 curved glass buttons from WatchPanel_PC scene.json:
 * - Slot 1: 223,238,291x163 (rightbutton_bg01 + deco_btn01 + aim_rightbutton_bg01)
 * - Slot 2: 194,401,235x165 (rightbutton_bg02 + deco_btn02 + aim_rightbutton_bg02)
 * - Slot 3: 185,567,240x168 (rightbutton_bg03 + aim_rightbutton_bg03)
 * - Slot 4: 216,732,262x127 (rightbutton_bg04 + aim_rightbutton_bg04)
 */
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
          {/* Back shadow plate (exact scene.json +3px, +2px @ alpha 0.39) */}
          <span className="hud-left-ghost" aria-hidden="true" />
          {/* Primary curved frosted glass plate (exact rightbutton_bg0N.png @ rgba(230,230,230,0.70)) */}
          <span className="hud-left-plate" aria-hidden="true" />
          {/* Official etched topographic contour overlay on Slots 1 & 2 (deco_btn01 / deco_btn02) */}
          {(slot === 1 || slot === 2) && <span className="hud-left-deco" aria-hidden="true" />}
          {/* Official glowing yellow hover/active bloom outline (aim_rightbutton_bg0N.png) */}
          <span className="hud-left-aim" aria-hidden="true" />
          {/* Foreground dark icon + HarmonyOS Sans label */}
          <span className="hud-left-content">
            <HudGlyph name={icon} />
            <span>{label}</span>
          </span>
        </button>
      ))}
    </nav>
  );
}
