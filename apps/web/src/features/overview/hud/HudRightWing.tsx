"use client";

import Link from "next/link";
import { HudIcon } from "@/components/security/HudIcons";
import type { AegisTheme } from "@/components/security/ThemeProvider";
import { DepthLayer } from "@/components/spatial/DepthLayer";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import type { WorkspaceDefinition } from "@/lib/workspaces";
import { HUD_CX, HUD_CY } from "./hudGeometry";

const ROW_CENTER_YS = [226, 293, 360, 427, 494];
const ROW_TILT_DEGS = [-3.2, -1.4, 0, 1.4, 3.2];
const TILE_HEIGHT = 58;
const RIGHT_TRACK_RADIUS = 238;
const MODES: SpatialMode[] = ["auto", "cursor", "gyro", "off"];

const TWO_LINE_LABELS: Record<string, [string, string]> = {
  "/events": ["Event", "Log"],
  "/detections": ["Alert", "Rules"],
  "/assets": ["Asset", "Roster"],
  "/incidents": ["Case", "Tracker"],
  "/network": ["Network", "NDR"],
  "/investigations": ["Threat", "Hunt"],
  "/evidence": ["Evidence", "Vault"],
  "/intelligence": ["Threat", "Intel"],
  "/automation": ["SOAR", "Flow"],
  "/vulnerabilities": ["Vuln", "Scan"]
};

interface HudRightWingProps {
  rows: WorkspaceDefinition[][];
  spatialMode: SpatialMode;
  theme: AegisTheme;
  onSelectMode: (mode: SpatialMode) => void;
  onToggleTheme: () => void;
}

/**
 * Component 5: Right Curved Wing — 2x5 frosted-acrylic rounded tiles hugging the exact right circular
 * contour with gentle tangent micro-tilt, crisp 2-line typography, subtle bottom scroll-fade peek,
 * and 5 segmented spatial-mode / theme pills.
 */
export function HudRightWing({
  rows,
  spatialMode,
  theme,
  onSelectMode,
  onToggleTheme
}: HudRightWingProps) {
  return (
    <DepthLayer preset="hud" zPx={24} className="hud-full-layer">
      <div aria-label="Tactical menu tiles">
        {rows.map((pair, idx) => {
          const rowCy = ROW_CENTER_YS[idx] ?? HUD_CY;
          const tilt = ROW_TILT_DEGS[idx] ?? 0;
          const dy = rowCy - HUD_CY;
          const dx = Math.round(Math.sqrt(Math.max(0, RIGHT_TRACK_RADIUS * RIGHT_TRACK_RADIUS - dy * dy)));
          const left = HUD_CX + dx;
          const top = Math.round(rowCy - TILE_HEIGHT / 2);

          return (
            <div
              key={idx}
              className="hud-right-tile-row"
              style={{ top, left, transform: `rotate(${tilt}deg)` }}
            >
              {pair.map((ws) => {
                const [line1, line2] = TWO_LINE_LABELS[ws.href] ?? [ws.shortLabel, ws.milestone];
                return (
                  <Link
                    key={ws.code}
                    href={ws.href}
                    className="hud-right-tile"
                    title={`${ws.title} (${ws.milestone})`}
                  >
                    <HudIcon name={ws.icon} size={18} />
                    <span className="hud-right-tile-lbl">
                      {line1}
                      <br />
                      {line2}
                    </span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Subtle translucent 6th-row peek + horizontal cut line (exact EndfieldHUD tray silhouette) */}
      <div className="hud-right-fade-peek" aria-hidden="true">
        <span className="hud-peek-stub" />
        <span className="hud-peek-stub" />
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
