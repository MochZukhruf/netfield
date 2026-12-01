"use client";

import type { KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import {
  HUD_CX,
  HUD_CY,
  HUD_HEIGHT,
  HUD_WIDTH,
  arcStrokePath,
  polarToCartesian,
  roundedAnnularSectorPath
} from "./hudGeometry";

interface HudBottomArcProps {
  spatialMode: SpatialMode;
  onToggleFlat: () => void;
}

/**
 * Component 4: Bottom Arc — 2 bold hatched amber-gold curved sectors with bright glowing yellow
 * bottom rim & crisp white icons/labels, plus yellow-rimmed Bottom-Left Operator Card + Red Power Orb.
 */
export function HudBottomArc({ spatialMode, onToggleFlat }: HudBottomArcProps) {
  const router = useRouter();
  const leftGoldPath = roundedAnnularSectorPath(HUD_CX, HUD_CY, 224, 282, 91.4, 121.5, 7);
  const rightGoldPath = roundedAnnularSectorPath(HUD_CX, HUD_CY, 224, 282, 58.5, 88.6, 7);
  const leftBottomGlow = arcStrokePath(HUD_CX, HUD_CY, 279, 92.6, 120);
  const rightBottomGlow = arcStrokePath(HUD_CX, HUD_CY, 279, 60, 87.4);

  const leftCenter = polarToCartesian(HUD_CX, HUD_CY, 253, 106.5);
  const rightCenter = polarToCartesian(HUD_CX, HUD_CY, 253, 73.5);

  const handleKeyNav = (href: string) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      router.push(href);
    }
  };

  return (
    <DepthLayer preset="hud" zPx={38} className="hud-full-layer">
      {/* Bold Hatched Amber-Gold Bottom Curved Sectors */}
      <svg
        className="hud-svg-canvas"
        viewBox={`0 0 ${HUD_WIDTH} ${HUD_HEIGHT}`}
        fill="none"
        aria-label="Bottom quick action arc"
      >
        <defs>
          <pattern id="hudGoldHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255, 255, 220, 0.14)" strokeWidth="1" />
          </pattern>
          <linearGradient id="hudGoldTabGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(166, 148, 36, 0.72)" />
            <stop offset="68%" stopColor="rgba(202, 184, 42, 0.88)" />
            <stop offset="100%" stopColor="rgba(232, 228, 56, 0.96)" />
          </linearGradient>
          <linearGradient id="hudGoldHoverGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#d9cf38" />
            <stop offset="100%" stopColor="#f4f85a" />
          </linearGradient>
          <filter id="hudGoldDrop" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#000000" floodOpacity="0.52" />
          </filter>
        </defs>

        {/* Left Gold Curved Tab: Event Log */}
        <g
          role="link"
          tabIndex={0}
          aria-label="Event Log"
          className="hud-sector-group"
          filter="url(#hudGoldDrop)"
          onClick={() => router.push("/events")}
          onKeyDown={handleKeyNav("/events")}
        >
          <path d={leftGoldPath} className="hud-sector-shape hud-sector-bottom-gold" />
          <path d={leftGoldPath} fill="url(#hudGoldHatch)" pointerEvents="none" />
          <path d={leftBottomGlow} stroke="#f5f866" strokeWidth="3.2" strokeLinecap="round" pointerEvents="none" />
          <g transform={`translate(${leftCenter.x - 44}, ${leftCenter.y - 9})`} stroke="#ffffff" strokeWidth="1.9" fill="none">
            <rect x="1" y="2" width="15" height="13" rx="1.5" />
            <path d="M5 6.5l2.6 2-2.6 2M9 10.5H13" />
          </g>
          <text x={leftCenter.x + 10} y={leftCenter.y + 4} textAnchor="middle" className="hud-gold-label">
            Event Log
          </text>
        </g>

        {/* Right Gold Curved Tab: Activity */}
        <g
          role="link"
          tabIndex={0}
          aria-label="Activity"
          className="hud-sector-group"
          filter="url(#hudGoldDrop)"
          onClick={() => router.push("/settings")}
          onKeyDown={handleKeyNav("/settings")}
        >
          <path d={rightGoldPath} className="hud-sector-shape hud-sector-bottom-gold" />
          <path d={rightGoldPath} fill="url(#hudGoldHatch)" pointerEvents="none" />
          <path d={rightBottomGlow} stroke="#f5f866" strokeWidth="3.2" strokeLinecap="round" pointerEvents="none" />
          <g transform={`translate(${rightCenter.x - 38}, ${rightCenter.y - 9})`} stroke="#ffffff" strokeWidth="1.9" fill="none">
            <path d="M2 13l4.5-4.5 3.2 2.6L15 4.5" />
            <path d="M11.5 4.5H15V8" />
          </g>
          <text x={rightCenter.x + 12} y={rightCenter.y + 4} textAnchor="middle" className="hud-gold-label">
            Activity
          </text>
        </g>
      </svg>

      {/* Bottom-Left: Red Glowing Power Orb + Yellow-Rimmed Endfield Operator Card */}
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
          <div className="hud-operator-avatar" aria-hidden="true">
            <svg viewBox="0 0 36 36" width="32" height="32" fill="none">
              <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" stroke="#e5e83b" strokeWidth="1.5" fill="rgba(229,232,59,0.12)" />
              <circle cx="18" cy="18" r="5" stroke="#f5f5f0" strokeWidth="1.4" />
              <path d="M18 7v4M18 25v4M8 18h4M24 18h4" stroke="#e5e83b" strokeWidth="1.1" />
            </svg>
          </div>

          <div className="aegis-mono" style={{ display: "grid", gap: 2 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: "#f5f5f0" }}>AEGIS-01</span>
              <span style={{ fontSize: 7.5, color: "#9fa8a2" }}>SOC LAB</span>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ fontSize: 17, fontWeight: 900, lineHeight: 1, color: "#f5f5f0" }}>04</span>
              <span style={{ fontSize: 7.5, color: "var(--aegis-accent)", letterSpacing: "0.06em" }}>CLEARANCE · M1</span>
            </div>
            <div className="hud-uid-chip">UID: 001-LAB-M1</div>
          </div>

          <div className="hud-operator-hex" aria-hidden="true">
            <span style={{ fontSize: 10, fontWeight: 900, color: "#151819" }}>▶</span>
          </div>
        </div>
      </div>

      {/* Bottom-Center Futuristic Wordmark */}
      <div className="hud-wordmark">
        <div className="hud-wordmark-row">
          <span className="hud-wordmark-tick" aria-hidden="true" />
          <span className="hud-wordmark-title">AEGIS</span>
          <span className="hud-wordmark-tick" aria-hidden="true" />
        </div>
        <div className="hud-wordmark-sub">UNIFIED SECOPS INTERFACE</div>
      </div>

      <div className="hud-footer-hint">
        ESC / ` WATCH HUD · SIDE BUTTONS SWITCH CENTER LENS · DEMO FIXTURES ONLY
      </div>
    </DepthLayer>
  );
}
