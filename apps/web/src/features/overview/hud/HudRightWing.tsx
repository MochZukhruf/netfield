"use client";

import { useState } from "react";
import Link from "next/link";
import type { WorkspaceDefinition } from "@/lib/workspaces";
import { HudGlyph } from "./HudGlyph";

/**
 * Exact 1920x1080 row anchor table extracted directly from WatchPanel_PC scene.json
 * (RightBottomNode/ScrollView/Viewport/ScrollViewContent/RightBotton/Group1..Group6):
 * Each tile is 119x119 (6.20% x 11.02%), 2 columns per row (12.8% pair width),
 * curving tightly around the outer right rim of the circular bezel with a 6th row
 * peeking cleanly under the bottom fade mask just like EndfieldHUD!
 */
const SCENE_ROWS = [
  { xPx: 1354, yPx: 356 }, // Row 1
  { xPx: 1388, yPx: 482 }, // Row 2 (peak right bulge)
  { xPx: 1372, yPx: 608 }, // Row 3
  { xPx: 1326, yPx: 732 }, // Row 4
  { xPx: 1270, yPx: 854 }, // Row 5
  { xPx: 1202, yPx: 974 }  // Row 6 (peeking & fading cleanly at bottom!)
] as const;

function sampleSceneRowX(yPx: number): number {
  // Smooth interpolation through the exact scene.json Group1..Group6 X curve
  for (let i = 0; i < SCENE_ROWS.length - 1; i++) {
    const a = SCENE_ROWS[i];
    const b = SCENE_ROWS[i + 1];
    if (yPx <= b.yPx || i === SCENE_ROWS.length - 2) {
      const t = Math.max(-0.5, Math.min(1.5, (yPx - a.yPx) / (b.yPx - a.yPx)));
      return a.xPx + (b.xPx - a.xPx) * t;
    }
  }
  return SCENE_ROWS[0].xPx;
}

export function HudRightWing({
  rows,
  onRecalibrate,
  onToggleTheme
}: {
  rows: WorkspaceDefinition[][];
  onRecalibrate?: () => void;
  onToggleTheme?: () => void;
}) {
  const [scrollPx, setScrollPx] = useState(0);
  const maxScroll = 122;

  const handleWheel = (e: React.WheelEvent<HTMLElement>) => {
    const delta = Math.sign(e.deltaY) * Math.min(48, Math.abs(e.deltaY) * 0.45);
    if (delta === 0) return;
    setScrollPx((prev) => Math.max(0, Math.min(maxScroll, prev + delta)));
  };

  return (
    <div className="hud-right-viewport" onWheel={handleWheel}>
      <nav className="hud-right-wing" aria-label="Tactical menu tiles">
        {rows.map((pair, idx) => {
          const baseY = SCENE_ROWS[idx]?.yPx ?? 356 + idx * 126;
          const yPx = baseY - scrollPx;
          const xPx = sampleSceneRowX(yPx);
          const rotDeg = ((yPx - 540) / 360) * 3.8;

          return (
            <div
              className="hud-tile-row"
              key={pair[0].code}
              style={{
                left: `${((xPx / 1920) * 100).toFixed(2)}%`,
                top: `${((yPx / 1080) * 100).toFixed(2)}%`,
                transform: `rotate(${rotDeg.toFixed(2)}deg)`
              }}
            >
              {pair.map((ws) => (
                <Link key={ws.code} href={ws.href} className="hud-module" title={ws.subtitle}>
                  <span className="hud-module-ghost" aria-hidden="true" />
                  <span className="hud-module-plate" aria-hidden="true" />
                  <span className="hud-module-aim" aria-hidden="true" />
                  <span className="hud-module-content">
                    <HudGlyph name={ws.icon} />
                    <span>{ws.title}</span>
                  </span>
                </Link>
              ))}
            </div>
          );
        })}

        {/* Peeking 6th utility row (non-link buttons so workspace link count stays strictly 10!) */}
        {(() => {
          const yPx = SCENE_ROWS[5].yPx - scrollPx;
          const xPx = sampleSceneRowX(yPx);
          const rotDeg = ((yPx - 540) / 360) * 3.8;
          return (
            <div
              className="hud-tile-row hud-tile-row-peek"
              style={{
                left: `${((xPx / 1920) * 100).toFixed(2)}%`,
                top: `${((yPx / 1080) * 100).toFixed(2)}%`,
                transform: `rotate(${rotDeg.toFixed(2)}deg)`
              }}
            >
              <button type="button" className="hud-module" onClick={onRecalibrate} title="Recalibrate gyro/tilt">
                <span className="hud-module-ghost" aria-hidden="true" />
                <span className="hud-module-plate" aria-hidden="true" />
                <span className="hud-module-aim" aria-hidden="true" />
                <span className="hud-module-content">
                  <HudGlyph name="sliders" />
                  <span>Calibrate</span>
                </span>
              </button>
              <button type="button" className="hud-module" onClick={onToggleTheme} title="Switch theme">
                <span className="hud-module-ghost" aria-hidden="true" />
                <span className="hud-module-plate" aria-hidden="true" />
                <span className="hud-module-aim" aria-hidden="true" />
                <span className="hud-module-content">
                  <HudGlyph name="radar" />
                  <span>Theme</span>
                </span>
              </button>
            </div>
          );
        })()}
      </nav>

      {/* Crisp bottom scroll underline + white diamond indicator (exact EndfieldHUD bottom-right detail) */}
      <div className="hud-right-scroll-marker" aria-hidden="true">
        <span className="hud-right-scroll-line" />
        <i className="hud-right-scroll-diamond" />
      </div>
    </div>
  );
}
