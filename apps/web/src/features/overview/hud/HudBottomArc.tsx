"use client";

import type { MouseEvent } from "react";
import { useRouter } from "next/navigation";

const DEG = Math.PI / 180;

function polar(cx: number, cy: number, r: number, deg: number) {
  return {
    x: Number((cx + r * Math.cos(deg * DEG)).toFixed(2)),
    y: Number((cy + r * Math.sin(deg * DEG)).toFixed(2))
  };
}

/**
 * Generates an exact circular annular sector path hugging the bottom curve of the 1000x1000 lens.
 */
function arcSector(cx: number, cy: number, rIn: number, rOut: number, startDeg: number, endDeg: number): string {
  const os = polar(cx, cy, rOut, startDeg);
  const oe = polar(cx, cy, rOut, endDeg);
  const ie = polar(cx, cy, rIn, endDeg);
  const is = polar(cx, cy, rIn, startDeg);
  return `M ${os.x} ${os.y} A ${rOut} ${rOut} 0 0 1 ${oe.x} ${oe.y} L ${ie.x} ${ie.y} A ${rIn} ${rIn} 0 0 0 ${is.x} ${is.y} Z`;
}

function bottomRimArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const s = polar(cx, cy, r, startDeg);
  const e = polar(cx, cy, r, endDeg);
  return `M ${s.x} ${s.y} A ${r} ${r} 0 0 1 ${e.x} ${e.y}`;
}

export function HudBottomArc() {
  const router = useRouter();

  // Concentric with the 1000x1000 circular lens (cx=500, cy=500, R_lens=500)
  // Left curved gold sector: 91.2 deg -> 128 deg | Right curved gold sector: 52 deg -> 88.8 deg
  const leftPath = arcSector(500, 500, 386, 488, 91.2, 128);
  const rightPath = arcSector(500, 500, 386, 488, 52, 88.8);
  const leftGlowEdge = bottomRimArc(500, 500, 476, 92.5, 126.5);
  const rightGlowEdge = bottomRimArc(500, 500, 476, 53.5, 87.5);
  const leftLabel = polar(500, 500, 434, 108.5);
  const rightLabel = polar(500, 500, 434, 71.5);

  const handleNav = (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    router.push(href);
  };

  return (
    <>
      {/* Bottom-Left Operator Profile Card */}
      <div className="hud-profile" aria-label="Operator profile status">
        <span className="hud-portrait" aria-hidden="true" />
        <div className="hud-profile-details">
          <strong>Lab Operator</strong>
          <div className="hud-profile-level">
            <b>01</b>
            <span>
              Access profile
              <br />
              <em>Demo analyst</em>
            </span>
          </div>
          <small>UID: AEGIS-LAB-01</small>
        </div>
        <span className="hud-profile-mark" aria-hidden="true">
          ❯❯
        </span>
      </div>

      {/* Lower Curved Gold Quick-Action Arc following the EXACT Circular Lens Contour */}
      <nav className="hud-gold-arc" aria-label="Bottom quick action arc">
        <svg className="hud-gold-svg" viewBox="0 0 1000 1000" fill="none">
          <defs>
            <pattern id="hudLowerHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
              <line x1="0" y1="0" x2="0" y2="12" stroke="rgba(255,255,220,0.16)" strokeWidth="1.5" />
            </pattern>
            <linearGradient id="hudLowerGoldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="rgba(164, 146, 38, 0.8)" />
              <stop offset="68%" stopColor="rgba(202, 182, 42, 0.92)" />
              <stop offset="100%" stopColor="rgba(248, 224, 52, 0.98)" />
            </linearGradient>
          </defs>

          {/* Left Curved Gold Tab: Event Log */}
          <a href="/events" aria-label="Event Log" className="hud-gold-sector" onClick={handleNav("/events")}>
            <path d={leftPath} fill="url(#hudLowerGoldGrad)" stroke="#ffe33c" strokeWidth="3" />
            <path d={leftPath} fill="url(#hudLowerHatch)" pointerEvents="none" />
            <path d={leftGlowEdge} stroke="#fff366" strokeWidth="12" strokeLinecap="round" pointerEvents="none" />
            <g transform={`translate(${leftLabel.x - 102}, ${leftLabel.y - 22})`} stroke="#fffef5" strokeWidth="4.2" fill="none">
              <rect x="2" y="4" width="32" height="28" rx="3" />
              <path d="M10 14l6 5-6 5M19 24h9" />
            </g>
            <text x={leftLabel.x + 12} y={leftLabel.y + 4} textAnchor="middle">
              Event Log
            </text>
          </a>

          {/* Right Curved Gold Tab: Activity */}
          <a href="/settings" aria-label="Activity" className="hud-gold-sector" onClick={handleNav("/settings")}>
            <path d={rightPath} fill="url(#hudLowerGoldGrad)" stroke="#ffe33c" strokeWidth="3" />
            <path d={rightPath} fill="url(#hudLowerHatch)" pointerEvents="none" />
            <path d={rightGlowEdge} stroke="#fff366" strokeWidth="12" strokeLinecap="round" pointerEvents="none" />
            <g transform={`translate(${rightLabel.x + 56}, ${rightLabel.y - 22})`} stroke="#fffef5" strokeWidth="4.2" fill="none">
              <path d="M2 30l10-10 8 6 14-16" />
              <path d="M24 10h10v10" />
            </g>
            <text x={rightLabel.x - 12} y={rightLabel.y + 4} textAnchor="middle">
              Activity
            </text>
          </a>

          {/* Iconic Orange Diamond Pip at the Top-Center Notch between the two Gold Tabs */}
          <rect
            x="488"
            y="876"
            width="24"
            height="24"
            fill="#ff8c1a"
            stroke="#3a240e"
            strokeWidth="3.5"
            transform="rotate(45 500 888)"
            pointerEvents="none"
          />
        </svg>
      </nav>

      <div className="hud-wordmark" aria-hidden="true">
        AEGIS
      </div>
    </>
  );
}
