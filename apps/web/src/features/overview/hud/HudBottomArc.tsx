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
  polarToCartesian,
  roundedAnnularSectorPath
} from "./hudGeometry";

interface HudBottomArcProps {
  spatialMode: SpatialMode;
  onToggleFlat: () => void;
}

/**
 * Component 4: Bottom Arc — 2 luminous amber-gold frosted curved sectors with crisp white icons
 * & labels (matching Storage & Activity Monitor), layered Bottom-Left Operator Profile Card + Red Power Orb,
 * and futuristic centered AEGIS wordmark.
 */
export function HudBottomArc({ spatialMode, onToggleFlat }: HudBottomArcProps) {
  const router = useRouter();
  const leftGoldPath = roundedAnnularSectorPath(HUD_CX, HUD_CY, 220, 268, 91.8, 120.5, 7);
  const rightGoldPath = roundedAnnularSectorPath(HUD_CX, HUD_CY, 220, 268, 59.5, 88.2, 7);
  const leftInnerBevel = roundedAnnularSectorPath(HUD_CX, HUD_CY, 224, 264, 92.6, 119.7, 5);
  const rightInnerBevel = roundedAnnularSectorPath(HUD_CX, HUD_CY, 224, 264, 60.3, 87.4, 5);

  const leftCenter = polarToCartesian(HUD_CX, HUD_CY, 244, 106);
  const rightCenter = polarToCartesian(HUD_CX, HUD_CY, 244, 74);

  const handleKeyNav = (href: string) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      router.push(href);
    }
  };

  return (
    <DepthLayer preset="hud" zPx={36} className="hud-full-layer">
      {/* Curved Bottom Amber-Gold Frosted Ring-Sector Links */}
      <svg
        className="hud-svg-canvas"
        viewBox={`0 0 ${HUD_WIDTH} ${HUD_HEIGHT}`}
        fill="none"
        aria-label="Bottom quick action arc"
      >
        <defs>
          <linearGradient id="hudGoldTabGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(222, 206, 62, 0.9)" />
            <stop offset="60%" stopColor="rgba(176, 158, 36, 0.86)" />
            <stop offset="100%" stopColor="rgba(128, 112, 22, 0.82)" />
          </linearGradient>
          <linearGradient id="hudGoldHoverGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f3f65c" />
            <stop offset="100%" stopColor="#d2c62a" />
          </linearGradient>
          <filter id="hudGoldDrop" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="5" stdDeviation="6" floodColor="#000000" floodOpacity="0.48" />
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
          <path d={leftInnerBevel} fill="none" stroke="rgba(255, 255, 240, 0.38)" strokeWidth="0.9" pointerEvents="none" />
          {/* Crisp White Terminal Icon */}
          <g transform={`translate(${leftCenter.x - 42}, ${leftCenter.y - 8})`} stroke="#ffffff" strokeWidth="1.7" fill="none">
            <rect x="1" y="2" width="14" height="12" rx="1.5" />
            <path d="M4.5 6l2.5 2-2.5 2M8.5 10H12" />
          </g>
          <text
            x={leftCenter.x + 8}
            y={leftCenter.y + 4}
            textAnchor="middle"
            className="hud-gold-label"
          >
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
          <path d={rightInnerBevel} fill="none" stroke="rgba(255, 255, 240, 0.38)" strokeWidth="0.9" pointerEvents="none" />
          {/* Crisp White Activity Chart Icon */}
          <g transform={`translate(${rightCenter.x - 36}, ${rightCenter.y - 8})`} stroke="#ffffff" strokeWidth="1.7" fill="none">
            <path d="M2 12l4-4 3 2.5 5-6" />
            <path d="M11 4.5h3v3" />
          </g>
          <text
            x={rightCenter.x + 12}
            y={rightCenter.y + 4}
            textAnchor="middle"
            className="hud-gold-label"
          >
            Activity
          </text>
        </g>
      </svg>

      {/* Bottom-Left: Red Glowing Circular Power Orb + Layered Endfield Operator Card */}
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
            <svg viewBox="0 0 36 36" width="30" height="30" fill="none">
              <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" stroke="#e5e83b" strokeWidth="1.4" fill="rgba(229,232,59,0.1)" />
              <circle cx="18" cy="18" r="5" stroke="#f5f5f0" strokeWidth="1.3" />
              <path d="M18 7v4M18 25v4M8 18h4M24 18h4" stroke="#e5e83b" strokeWidth="1.1" />
            </svg>
          </div>

          <div className="aegis-mono" style={{ display: "grid", gap: 2 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "#f5f5f0" }}>AEGIS-01</span>
              <span style={{ fontSize: 7.5, color: "#9fa8a2" }}>SOC LAB</span>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 900, lineHeight: 1, color: "#f5f5f0" }}>04</span>
              <span style={{ fontSize: 7.5, color: "#b6bfb8", letterSpacing: "0.06em" }}>CLEARANCE</span>
            </div>
            <div className="hud-uid-chip">UID: 001-LAB-M1</div>
          </div>

          <div className="hud-operator-hex" aria-hidden="true">
            <span style={{ fontSize: 9, fontWeight: 900, color: "#151819" }}>M1</span>
          </div>
        </div>
      </div>

      {/* Bottom-Center Futuristic Wordmark with Flanking Accent Ticks */}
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
