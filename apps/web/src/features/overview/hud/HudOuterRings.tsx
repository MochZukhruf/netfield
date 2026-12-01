import { DepthLayer } from "@/components/spatial/DepthLayer";
import {
  HUD_CX,
  HUD_CY,
  HUD_HEIGHT,
  HUD_WIDTH,
  annularSectorPath,
  arcStrokePath
} from "./hudGeometry";

interface HudOuterRingsProps {
  motionEnabled: boolean;
}

/**
 * Component 1: Exact concentric circular framework, swept translucent side wing arcs,
 * luminous white bezel accent segments, and 12-o'clock yellow pointer triangle.
 */
export function HudOuterRings({ motionEnabled }: HudOuterRingsProps) {
  const leftSweptWing = annularSectorPath(HUD_CX, HUD_CY, 336, 396, 138, 198);
  const rightSweptWing = annularSectorPath(HUD_CX, HUD_CY, 336, 396, -24, 34);
  const topYellowAccent = arcStrokePath(HUD_CX, HUD_CY, 220, 266, 338);
  const rightWhiteArc = arcStrokePath(HUD_CX, HUD_CY, 224, -18, 42);
  const leftWhiteArc = arcStrokePath(HUD_CX, HUD_CY, 224, 126, 206);
  const bottomSubtleArc = arcStrokePath(HUD_CX, HUD_CY, 274, 58, 122);

  return (
    <DepthLayer preset="background" zPx={-32} className="hud-full-layer" ariaHidden>
      <svg className="hud-svg-canvas" viewBox={`0 0 ${HUD_WIDTH} ${HUD_HEIGHT}`} fill="none">
        <defs>
          <linearGradient id="hudWingFadeL" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(245, 245, 240, 0.08)" />
            <stop offset="100%" stopColor="rgba(245, 245, 240, 0.01)" />
          </linearGradient>
          <linearGradient id="hudWingFadeR" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(245, 245, 240, 0.07)" />
            <stop offset="100%" stopColor="rgba(245, 245, 240, 0.01)" />
          </linearGradient>
        </defs>

        {/* Large outer perimeter ring (extends gracefully near top/bottom viewport edges) */}
        <circle cx={HUD_CX} cy={HUD_CY} r={374} stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />

        {/* Subtle mid-field dashed orbital ring */}
        <circle
          cx={HUD_CX}
          cy={HUD_CY}
          r={294}
          stroke="var(--aegis-ring-stroke)"
          strokeWidth="1"
          strokeDasharray="3 14"
          className={motionEnabled ? "hud-spin-slow" : undefined}
        />

        {/* Swept translucent side wing arcs (100% concentric around HUD_CX, HUD_CY) */}
        <path
          d={leftSweptWing}
          fill="url(#hudWingFadeL)"
          stroke="var(--aegis-ring-stroke)"
          strokeWidth="1.2"
        />
        <path
          d={rightSweptWing}
          fill="url(#hudWingFadeR)"
          stroke="var(--aegis-ring-stroke)"
          strokeWidth="1.2"
        />

        {/* Center bezel outer frame & luminous highlight arc brackets */}
        <circle cx={HUD_CX} cy={HUD_CY} r={220} stroke="var(--aegis-ring-stroke)" strokeWidth="1.1" />
        <path d={topYellowAccent} stroke="var(--aegis-accent)" strokeWidth="2.4" strokeLinecap="round" />
        <path d={rightWhiteArc} stroke="rgba(245, 245, 240, 0.85)" strokeWidth="3.2" strokeLinecap="round" />
        <path d={leftWhiteArc} stroke="rgba(245, 245, 240, 0.85)" strokeWidth="3.2" strokeLinecap="round" />
        <path d={bottomSubtleArc} stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />

        {/* Hollow yellow pointer triangle at 12 o'clock (exact EndfieldHUD detail) */}
        <polygon
          points={`${HUD_CX},${HUD_CY - 208} ${HUD_CX - 11},${HUD_CY - 190} ${HUD_CX + 11},${HUD_CY - 190}`}
          fill="none"
          stroke="var(--aegis-accent)"
          strokeWidth="1.4"
        />

        {/* Technical '+' crosshairs around outer perimeter */}
        <path d="M652 84h10M657 79v10" stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />
        <path d="M292 618h10M297 613v10" stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />
        <path d="M686 608h10M691 603v10" stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />
      </svg>
    </DepthLayer>
  );
}
