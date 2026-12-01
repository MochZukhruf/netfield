import Link from "next/link";
import type { WorkspaceDefinition } from "@/lib/workspaces";
import { HudGlyph } from "./HudGlyph";

export function HudRightWing({ rows }: { rows: WorkspaceDefinition[][] }) {
  return (
    <nav className="hud-right-wing" aria-label="Tactical menu tiles">
      {rows.map((pair) => (
        <div className="hud-tile-row" key={pair[0].code}>
          {pair.map((ws) => (
            <Link key={ws.code} href={ws.href} className="hud-glass hud-module" title={ws.subtitle}>
              <span className="hud-card-face">
                <span className="hud-card-inner">
                  <HudGlyph name={ws.icon} />
                  <span>{ws.title}</span>
                </span>
              </span>
              {ws.status === "ACTIVE" && <i className="hud-pip" aria-hidden="true" />}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
