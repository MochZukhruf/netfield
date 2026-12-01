"use client";

import { useRouter } from "next/navigation";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import {
  HUD_CX,
  HUD_CY,
  HUD_HEIGHT,
  HUD_WIDTH,
  annularSectorPath,
  polarToCartesian
} from "./hudGeometry";

interface HudBottomArcProps {
  spatialMode: SpatialMode;
  onToggleFlat: () => void;
}

/**
 * Component 4: Bottom Arc — 2 TRUE curved annular gold/yellow ring-sector tabs
 * hugging the bottom perimeter (zero collision with operator card or wordmark),
 * plus Bottom-Left Red Power Orb + Operator Badge and Bottom-Center AEGIS wordmark.
 */
export function HudBottomArc({ spatialMode, onToggleFlat }: HudBottomArcProps) {
  const router = useRouter();
  const leftGoldPath = annularSectorPath(HUD_CX, HUD_CY, 218, 266, 91.5, 118);
  const rightGoldPath = annularSectorPath(HUD_CX, HUD_CY, 218, 266, 62, 88.5);
  const leftLabelPos = polarToCartesian(HUD_CX, HUD_CY, 242, 104.5);
  const rightLabelPos = polarToCartesian(HUD_CX, HUD_CY, 242, 75.5);

  const handleKeyNav = (href: string) => (e: React.KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      router.push(href);
    }
  };

  return (
    <DepthLayer preset="hud" zPx={26} className="hud-full-layer">
      {/* Curved Bottom Gold Annular Ring-Sector Links */}
      <svg
        className="hud-svg-canvas"
        viewBox={`0 0 ${HUD_WIDTH} ${HUD_HEIGHT}`}
        fill="none"
        aria-label="Bottom quick action arc"
      >
        <defs>
          <linearGradient id="hudGoldTabGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#d8cc38" />
            <stop offset="100%" stopColor="#9f8e1c" />
          </linearGradient>
        </defs>

        <g
          role="link"
          tabIndex={0}
          aria-label="Event Log"
          className="hud-sector-group"
          onClick={() => router.push("/events")}
          onKeyDown={handleKeyNav("/events")}
        >
          <path d={leftGoldPath} className="hud-sector-shape hud-sector-bottom-gold" />
          <text
            x={leftLabelPos.x}
            y={leftLabelPos.y + 4}
            textAnchor="middle"
            className="hud-sector-label"
            style={{ fontSize: 11 }}
          >
            Event Log
          </text>
        </g>

        <g
          role="link"
          tabIndex={0}
          aria-label="Activity"
          className="hud-sector-group"
          onClick={() => router.push("/settings")}
          onKeyDown={handleKeyNav("/settings")}
        >
          <path d={rightGoldPath} className="hud-sector-shape hud-sector-bottom-gold" />
          <text
            x={rightLabelPos.x}
            y={rightLabelPos.y + 4}
            textAnchor="middle"
            className="hud-sector-label"
            style={{ fontSize: 11 }}
          >
            Activity
          </text>
        </g>
      </svg>

      {/* Bottom-Left: Red Circular Power/Flat Orb + Operator Card (Clear of left gold tab) */}
      <div className="hud-operator-dock">
        <button
          type="button"
          className="hud-power-orb"
          title={spatialMode === "off" ? "Resume Auto Spatial Motion" : "Toggle Flat / Pause Spatial Motion"}
          aria-label={spatialMode === "off" ? "Resume spatial motion" : "Disable spatial motion"}
          onClick={onToggleFlat}
        >
          ⏻
        </button>

        <div className="hud-operator-card" aria-label="Operator profile status">
          <div className="hud-operator-avatar" aria-hidden="true">AE</div>
          <div className="aegis-mono" style={{ lineHeight: 1.2 }}>
            <div style={{ fontSize: 11, fontWeight: 800 }}>AEGIS-01</div>
            <div style={{ fontSize: 8.5, color: "#9fa8a2" }}>SOC LAB · M1</div>
          </div>
          <div
            className="aegis-mono"
            style={{
              textAlign: "right",
              lineHeight: 1.1,
              paddingLeft: 7,
              borderLeft: "1px solid rgba(255,255,255,0.16)"
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 900, color: "var(--aegis-accent)" }}>04</div>
            <div style={{ fontSize: 7, color: "#9fa8a2" }}>TIER</div>
          </div>
        </div>
      </div>

      {/* Bottom-Center Wordmark (Strictly below outer bottom rim, zero overlap) */}
      <div className="hud-wordmark">
        <div className="hud-wordmark-title">AEGIS</div>
        <div className="hud-wordmark-sub">UNIFIED SECOPS INTERFACE</div>
      </div>

      <div className="hud-footer-hint">
        PRESS ` FOR WATCH HUD / SIDE BUTTONS SWITCH CENTER LENS / DEMO FIXTURES ONLY
      </div>
    </DepthLayer>
  );
}
