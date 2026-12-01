"use client";

import type { KeyboardEvent } from "react";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import {
  HUD_CX,
  HUD_CY,
  HUD_HEIGHT,
  HUD_WIDTH,
  polarToCartesian,
  roundedAnnularSectorPath
} from "./hudGeometry";

export type CenterLensTab = "system" | "display" | "events" | "security";

interface LeftSectorDef {
  id: CenterLensTab;
  label: string;
  startDeg: number;
  endDeg: number;
  hasPip?: boolean;
}

/**
 * 4 rounded polar annular ring sectors (R=258..366), leaving a clean 22px optical conduit
 * channel for the parallel ribbon-bus connector wires into the center bezel (R=236).
 */
const LEFT_SECTORS: LeftSectorDef[] = [
  { id: "system", label: "System", startDeg: 201, endDeg: 220.5 },
  { id: "display", label: "Display", startDeg: 180.5, endDeg: 199, hasPip: true },
  { id: "events", label: "Events", startDeg: 160, endDeg: 178.5, hasPip: true },
  { id: "security", label: "About", startDeg: 139, endDeg: 158 }
];

function SectorGlyph({ id, x, y }: { id: CenterLensTab; x: number; y: number }) {
  const stroke = "#141718";
  switch (id) {
    case "system":
      return (
        <g transform={`translate(${x - 10}, ${y - 18})`} stroke={stroke} strokeWidth="2" fill="none">
          <path d="M5.5 2.5v14M14.5 2.5v14M2 6.5h16M2 12.5h16" />
        </g>
      );
    case "display":
      return (
        <g transform={`translate(${x - 10}, ${y - 18})`} stroke={stroke} strokeWidth="1.9" fill="none">
          <rect x="2" y="2.5" width="16" height="11" rx="1.4" />
          <path d="M6.5 16.5h7M10 13.5v3" />
        </g>
      );
    case "events":
      return (
        <g transform={`translate(${x - 10}, ${y - 18})`} stroke={stroke} strokeWidth="1.9" fill="none">
          <rect x="2" y="2.5" width="16" height="12.5" rx="1.4" />
          <path d="M5.5 7l2.8 2.2-2.8 2.2M10.5 11.4H14.5" />
        </g>
      );
    case "security":
      return (
        <g transform={`translate(${x - 10}, ${y - 18})`} stroke={stroke} strokeWidth="1.9" fill="none">
          <circle cx="10" cy="9" r="7.5" />
          <path d="M10 8v4.5M10 5.4h.01" strokeLinecap="round" />
        </g>
      );
  }
}

interface HudLeftWingProps {
  activeTab: CenterLensTab;
  onSelectTab: (tab: CenterLensTab) => void;
}

/**
 * Component 3: Left Curved Wing — 4 machined rounded frosted-acrylic annular ring sectors.
 * Active state glows pure luminous white with warm yellow-gold outer bloom (matching EndfieldHUD).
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
            <stop offset="0%" stopColor="rgba(244, 246, 243, 0.92)" />
            <stop offset="55%" stopColor="rgba(212, 217, 212, 0.86)" />
            <stop offset="100%" stopColor="rgba(176, 182, 177, 0.8)" />
          </linearGradient>
          <linearGradient id="hudActivePearlGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="72%" stopColor="#f6f8ee" />
            <stop offset="100%" stopColor="#ecefd8" />
          </linearGradient>
          <filter id="hudWingDrop" x="-18%" y="-18%" width="136%" height="136%">
            <feDropShadow dx="0" dy="7" stdDeviation="7" floodColor="#000000" floodOpacity="0.46" />
          </filter>
        </defs>

        {LEFT_SECTORS.map((sec) => {
          const isActive = activeTab === sec.id;
          const midDeg = (sec.startDeg + sec.endDeg) / 2;
          const center = polarToCartesian(HUD_CX, HUD_CY, 312, midDeg);
          const outerPath = roundedAnnularSectorPath(HUD_CX, HUD_CY, 258, 366, sec.startDeg, sec.endDeg, 9);
          const innerBevel = roundedAnnularSectorPath(
            HUD_CX,
            HUD_CY,
            262,
            362,
            sec.startDeg + 0.6,
            sec.endDeg - 0.6,
            7
          );
          const pipPos = polarToCartesian(HUD_CX, HUD_CY, 266, sec.endDeg - 2.2);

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
              <path
                d={innerBevel}
                fill="none"
                stroke={isActive ? "rgba(229, 232, 59, 0.72)" : "rgba(255, 255, 255, 0.45)"}
                strokeWidth="1"
                pointerEvents="none"
              />
              <SectorGlyph id={sec.id} x={center.x} y={center.y} />
              <text x={center.x} y={center.y + 16} textAnchor="middle" className="hud-sector-label">
                {sec.label}
              </text>

              {/* Iconic Endfield orange diamond notification pip */}
              {sec.hasPip ? (
                <rect
                  x={pipPos.x - 4.5}
                  y={pipPos.y - 4.5}
                  width="9"
                  height="9"
                  fill="#ff7a1a"
                  stroke="#141718"
                  strokeWidth="1.4"
                  transform={`rotate(45 ${pipPos.x} ${pipPos.y})`}
                  pointerEvents="none"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
    </DepthLayer>
  );
}
