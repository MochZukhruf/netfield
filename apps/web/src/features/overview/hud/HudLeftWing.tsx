"use client";

import type { KeyboardEvent } from "react";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import {
  HUD_CX,
  HUD_CY,
  HUD_HEIGHT,
  HUD_WIDTH,
  annularSectorPath,
  polarToCartesian
} from "./hudGeometry";

export type CenterLensTab = "system" | "display" | "events" | "security";

interface LeftSectorDef {
  id: CenterLensTab;
  label: string;
  startDeg: number;
  endDeg: number;
}

/**
 * 4 true polar annular ring sectors along the left perimeter (R_in=232, R_out=330).
 * Every inner edge curves cleanly parallel to the 210px center lens with zero overlap.
 */
const LEFT_SECTORS: LeftSectorDef[] = [
  { id: "system", label: "System", startDeg: 200, endDeg: 218.5 },
  { id: "display", label: "Display", startDeg: 181, endDeg: 197.5 },
  { id: "events", label: "Events", startDeg: 162, endDeg: 178.5 },
  { id: "security", label: "About", startDeg: 142.5, endDeg: 159.5 }
];

function SectorGlyph({ id, x, y }: { id: CenterLensTab; x: number; y: number }) {
  const stroke = "#151819";
  switch (id) {
    case "system":
      return (
        <g transform={`translate(${x - 9}, ${y - 16})`} stroke={stroke} strokeWidth="1.8" fill="none">
          <path d="M5 3v12M13 3v12M2 6h14M2 12h14" />
        </g>
      );
    case "display":
      return (
        <g transform={`translate(${x - 9}, ${y - 16})`} stroke={stroke} strokeWidth="1.7" fill="none">
          <rect x="2" y="3" width="14" height="10" rx="1" />
          <path d="M6 16h6M9 13v3" />
        </g>
      );
    case "events":
      return (
        <g transform={`translate(${x - 9}, ${y - 16})`} stroke={stroke} strokeWidth="1.7" fill="none">
          <rect x="2" y="3" width="14" height="11" rx="1" />
          <path d="M5 7l2.5 2L5 11M9.5 11H13" />
        </g>
      );
    case "security":
      return (
        <g transform={`translate(${x - 9}, ${y - 16})`} stroke={stroke} strokeWidth="1.7" fill="none">
          <circle cx="9" cy="9" r="7" />
          <path d="M9 8v4M9 5.5h.01" strokeLinecap="round" />
        </g>
      );
  }
}

interface HudLeftWingProps {
  activeTab: CenterLensTab;
  onSelectTab: (tab: CenterLensTab) => void;
}

/**
 * Component 3: Left Curved Wing — 4 mathematically exact curved annular ring-sector tabs.
 */
export function HudLeftWing({ activeTab, onSelectTab }: HudLeftWingProps) {
  const handleKeyDown = (e: KeyboardEvent<SVGGElement>, id: CenterLensTab) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelectTab(id);
    }
  };

  return (
    <DepthLayer preset="hud" zPx={20} className="hud-full-layer">
      <svg
        className="hud-svg-canvas"
        viewBox={`0 0 ${HUD_WIDTH} ${HUD_HEIGHT}`}
        fill="none"
        aria-label="Left curved navigation wing"
      >
        <defs>
          <linearGradient id="hudSilverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(246, 247, 244, 0.94)" />
            <stop offset="100%" stopColor="rgba(202, 206, 201, 0.86)" />
          </linearGradient>
          <linearGradient id="hudYellowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#eff24e" />
            <stop offset="100%" stopColor="#d2d425" />
          </linearGradient>
        </defs>

        {LEFT_SECTORS.map((sec) => {
          const isActive = activeTab === sec.id;
          const midDeg = (sec.startDeg + sec.endDeg) / 2;
          const center = polarToCartesian(HUD_CX, HUD_CY, 281, midDeg);
          const d = annularSectorPath(HUD_CX, HUD_CY, 232, 330, sec.startDeg, sec.endDeg);

          return (
            <g
              key={sec.id}
              role="button"
              tabIndex={0}
              aria-label={sec.label}
              aria-pressed={isActive}
              className="hud-sector-group"
              onClick={() => onSelectTab(sec.id)}
              onKeyDown={(e) => handleKeyDown(e, sec.id)}
            >
              <path
                d={d}
                className={`hud-sector-shape ${isActive ? "hud-sector-left-active" : "hud-sector-left-idle"}`}
              />
              <SectorGlyph id={sec.id} x={center.x} y={center.y} />
              <text x={center.x} y={center.y + 15} textAnchor="middle" className="hud-sector-label">
                {sec.label}
              </text>
            </g>
          );
        })}
      </svg>
    </DepthLayer>
  );
}
