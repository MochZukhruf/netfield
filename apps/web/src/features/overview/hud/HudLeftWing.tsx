"use client";

import type { KeyboardEvent } from "react";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import {
  HUD_CX,
  HUD_CY,
  HUD_HEIGHT,
  HUD_WIDTH,
  arcStrokePath,
  polarToCartesian,
  roundedAnnularSectorPath
} from "./hudGeometry";

export type CenterLensTab = "system" | "display" | "events" | "security";

interface LeftSectorDef {
  id: CenterLensTab;
  label: string;
  startDeg: number;
  endDeg: number;
}

/**
 * 4 rounded polar annular ring sectors hugging the left contour of the center lens (R=234..332).
 * Clean uniform 2.2-deg radial gaps with zero overlap.
 */
const LEFT_SECTORS: LeftSectorDef[] = [
  { id: "system", label: "System", startDeg: 201.5, endDeg: 221 },
  { id: "display", label: "Display", startDeg: 181.2, endDeg: 199.3 },
  { id: "events", label: "Events", startDeg: 160.8, endDeg: 179.0 },
  { id: "security", label: "About", startDeg: 139.5, endDeg: 158.6 }
];

function SectorGlyph({ id, x, y }: { id: CenterLensTab; x: number; y: number }) {
  const stroke = "#141718";
  switch (id) {
    case "system":
      return (
        <g transform={`translate(${x - 9}, ${y - 17})`} stroke={stroke} strokeWidth="1.9" fill="none">
          <path d="M5 2.5v13M13 2.5v13M2 6h14M2 12h14" />
        </g>
      );
    case "display":
      return (
        <g transform={`translate(${x - 9}, ${y - 17})`} stroke={stroke} strokeWidth="1.8" fill="none">
          <rect x="2" y="2.5" width="14" height="10" rx="1.2" />
          <path d="M6 15.5h6M9 12.5v3" />
        </g>
      );
    case "events":
      return (
        <g transform={`translate(${x - 9}, ${y - 17})`} stroke={stroke} strokeWidth="1.8" fill="none">
          <rect x="2" y="2.5" width="14" height="11.5" rx="1.2" />
          <path d="M5 6.5l2.5 2L5 10.5M9.5 10.5H13" />
        </g>
      );
    case "security":
      return (
        <g transform={`translate(${x - 9}, ${y - 17})`} stroke={stroke} strokeWidth="1.8" fill="none">
          <circle cx="9" cy="8.5" r="6.8" />
          <path d="M9 7.5v4.2M9 5.2h.01" strokeLinecap="round" />
        </g>
      );
  }
}

interface HudLeftWingProps {
  activeTab: CenterLensTab;
  onSelectTab: (tab: CenterLensTab) => void;
}

/**
 * Component 3: Left Curved Wing — 4 machined rounded frosted-acrylic annular ring sectors
 * with inner specular bevel rims and active yellow indicator bar.
 */
export function HudLeftWing({ activeTab, onSelectTab }: HudLeftWingProps) {
  const handleKeyDown = (e: KeyboardEvent<SVGGElement>, id: CenterLensTab) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelectTab(id);
    }
  };

  return (
    <DepthLayer preset="hud" zPx={24} className="hud-full-layer">
      <svg
        className="hud-svg-canvas"
        viewBox={`0 0 ${HUD_WIDTH} ${HUD_HEIGHT}`}
        fill="none"
        aria-label="Left curved navigation wing"
      >
        <defs>
          <linearGradient id="hudSilverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(248, 250, 246, 0.96)" />
            <stop offset="55%" stopColor="rgba(222, 226, 221, 0.9)" />
            <stop offset="100%" stopColor="rgba(188, 194, 189, 0.84)" />
          </linearGradient>
          <linearGradient id="hudYellowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f4f766" />
            <stop offset="55%" stopColor="#e5e83b" />
            <stop offset="100%" stopColor="#c4c71e" />
          </linearGradient>
          <filter id="hudWingDrop" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#000000" floodOpacity="0.42" />
          </filter>
        </defs>

        {LEFT_SECTORS.map((sec) => {
          const isActive = activeTab === sec.id;
          const midDeg = (sec.startDeg + sec.endDeg) / 2;
          const center = polarToCartesian(HUD_CX, HUD_CY, 283, midDeg);
          const outerPath = roundedAnnularSectorPath(HUD_CX, HUD_CY, 234, 332, sec.startDeg, sec.endDeg, 8);
          const innerBevel = roundedAnnularSectorPath(
            HUD_CX,
            HUD_CY,
            238,
            328,
            sec.startDeg + 0.7,
            sec.endDeg - 0.7,
            6
          );
          const activeInnerBar = arcStrokePath(HUD_CX, HUD_CY, 237, sec.startDeg + 2.5, sec.endDeg - 2.5);

          return (
            <g
              key={sec.id}
              role="button"
              tabIndex={0}
              aria-label={sec.label}
              aria-pressed={isActive}
              className="hud-sector-group"
              filter="url(#hudWingDrop)"
              onClick={() => onSelectTab(sec.id)}
              onKeyDown={(e) => handleKeyDown(e, sec.id)}
            >
              <path
                d={outerPath}
                className={`hud-sector-shape ${isActive ? "hud-sector-left-active" : "hud-sector-left-idle"}`}
              />
              {/* Delicate machined inner specular bevel line */}
              <path
                d={innerBevel}
                fill="none"
                stroke={isActive ? "rgba(255, 255, 255, 0.72)" : "rgba(255, 255, 255, 0.45)"}
                strokeWidth="0.9"
                pointerEvents="none"
              />
              {/* Crisp dark accent bar along inner edge when active */}
              {isActive ? (
                <path
                  d={activeInnerBar}
                  fill="none"
                  stroke="#151819"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  pointerEvents="none"
                />
              ) : null}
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
