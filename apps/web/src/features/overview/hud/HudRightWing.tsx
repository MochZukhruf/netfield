"use client";

import { useState } from "react";
import Link from "next/link";
import type { WorkspaceDefinition } from "@/lib/workspaces";
import { HudGlyph } from "./HudGlyph";
import { evaluateRightWingRowPose } from "./slantCurve";

export function HudRightWing({ rows }: { rows: WorkspaceDefinition[][] }) {
  const [scrollOffset, setScrollOffset] = useState(0);

  const handleWheel = (e: React.WheelEvent<HTMLElement>) => {
    const delta = Math.sign(e.deltaY) * Math.min(0.28, Math.abs(e.deltaY) / 360);
    if (delta === 0) return;
    setScrollOffset((prev) => Math.max(-0.55, Math.min(0.55, prev + delta)));
  };

  return (
    <nav
      className="hud-right-wing"
      aria-label="Tactical menu tiles"
      onWheel={handleWheel}
    >
      {rows.map((pair, idx) => {
        const pose = evaluateRightWingRowPose(idx, rows.length, scrollOffset);
        return (
          <div
            className="hud-tile-row"
            key={pair[0].code}
            style={{
              top: `${pose.topPct}%`,
              left: `${pose.leftPct}%`,
              opacity: pose.opacity,
              transform: `rotate(${pose.rotateDeg}deg) skewX(${pose.skewDeg}deg)`
            }}
          >
            {pair.map((ws) => (
              <Link key={ws.code} href={ws.href} className="hud-module" title={ws.subtitle}>
                {/* Ghosted back-plate + crisp micro-grid front tile (button_bg01.png) + hover bloom (aim_button_bg01.png) */}
                <span className="hud-module-ghost" aria-hidden="true" />
                <span className="hud-module-plate" aria-hidden="true" />
                <span className="hud-module-aim" aria-hidden="true" />
                <span className="hud-module-content">
                  <HudGlyph name={ws.icon} />
                  <span>{ws.title}</span>
                </span>
                {ws.status === "ACTIVE" && <i className="hud-pip" aria-hidden="true" />}
              </Link>
            ))}
          </div>
        );
      })}

      {/* Right-wing curved scroll rail indicator (matches EndfieldHUD scroll bars) */}
      <div className="hud-right-scroll-rail" aria-hidden="true">
        {rows.map((pair, idx) => {
          const active = Math.round(scrollOffset * 2 + 2) === idx;
          return <span key={pair[0].code} data-active={active ? "true" : "false"} />;
        })}
      </div>
    </nav>
  );
}
