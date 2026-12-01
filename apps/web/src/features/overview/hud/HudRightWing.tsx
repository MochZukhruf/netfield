"use client";

import Link from "next/link";
import { HudIcon } from "@/components/security/HudIcons";
import type { AegisTheme } from "@/components/security/ThemeProvider";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import type { WorkspaceDefinition } from "@/lib/workspaces";
import { HUD_CX, HUD_CY } from "./hudGeometry";

const ROW_CENTER_YS = [226, 293, 360, 427, 494];
const TILE_HEIGHT = 58;
const RIGHT_TRACK_RADIUS = 236;
const MODES: SpatialMode[] = ["auto", "cursor", "gyro", "off"];

interface HudRightWingProps {
  rows: WorkspaceDefinition[][];
  spatialMode: SpatialMode;
  theme: AegisTheme;
  onSelectMode: (mode: SpatialMode) => void;
  onToggleTheme: () => void;
}

/**
 * Component 5: Right Curved Wing — 2x5 frosted-white rounded tiles positioned along the exact
 * circle equation x = HUD_CX + sqrt(R^2 - (y - HUD_CY)^2) so every row hugs the center lens evenly.
 */
export function HudRightWing({
  rows,
  spatialMode,
  theme,
  onSelectMode,
  onToggleTheme
}: HudRightWingProps) {
  return (
    <DepthLayer preset="hud" zPx={20} className="hud-full-layer">
      <div aria-label="Tactical menu tiles">
        {rows.map((pair, idx) => {
          const rowCy = ROW_CENTER_YS[idx] ?? HUD_CY;
          const dy = rowCy - HUD_CY;
          const dx = Math.round(Math.sqrt(Math.max(0, RIGHT_TRACK_RADIUS * RIGHT_TRACK_RADIUS - dy * dy)));
          const left = HUD_CX + dx;
          const top = Math.round(rowCy - TILE_HEIGHT / 2);

          return (
            <div key={idx} className="hud-right-tile-row" style={{ top, left }}>
              {pair.map((ws) => (
                <Link
                  key={ws.code}
                  href={ws.href}
                  className="hud-right-tile"
                  title={`${ws.title} (${ws.milestone})`}
                >
                  <HudIcon name={ws.icon} size={18} />
                  <span className="hud-right-tile-lbl">{ws.shortLabel}</span>
                </Link>
              ))}
            </div>
          );
        })}
      </div>

      {/* 5 Segmented Indicator Bars below the Right Curved Wing */}
      <div className="hud-right-segments" role="group" aria-label="Quick spatial mode bars">
        {MODES.map((m) => (
          <button
            key={m}
            type="button"
            className="hud-seg-pill"
            aria-pressed={spatialMode === m}
            aria-label={`Set spatial mode ${m === "off" ? "FLAT" : m.toUpperCase()}`}
            title={`Spatial: ${m === "off" ? "FLAT" : m.toUpperCase()}`}
            onClick={() => onSelectMode(m)}
          />
        ))}
        <button
          type="button"
          className="hud-seg-pill"
          aria-pressed={theme === "light"}
          aria-label="Toggle light or dark theme"
          title={`Switch theme (current: ${theme})`}
          onClick={onToggleTheme}
        />
      </div>
    </DepthLayer>
  );
}
