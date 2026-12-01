import { DepthLayer } from "@/components/spatial/DepthLayer";
import {
  HUD_CX,
  HUD_CY,
  HUD_HEIGHT,
  HUD_WIDTH,
  annularSectorPath,
  arcStrokePath,
  polarToCartesian
} from "./hudGeometry";

interface HudOuterRingsProps {
  motionEnabled: boolean;
}

const BEZEL_TICKS = Array.from({ length: 120 }, (_, i) => {
  const angle = i * 3;
  const isMajor = i % 10 === 0;
  const isMid = i % 5 === 0 && !isMajor;
  const r1 = 216;
  const r2 = isMajor ? 226 : isMid ? 222 : 219;
  const p1 = polarToCartesian(HUD_CX, HUD_CY, r1, angle);
  const p2 = polarToCartesian(HUD_CX, HUD_CY, r2, angle);
  return { angle, isMajor, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
});

/**
 * Component 1: Exact EndfieldHUD concentric circular framework — 360-deg precision degree ticks,
 * glowing white optical bezel brackets, yellow orbital progress arc + tip beacon,
 * swept translucent side wing outlines, and technical '+' markers.
 */
export function HudOuterRings({ motionEnabled }: HudOuterRingsProps) {
  const leftSweptWing = annularSectorPath(HUD_CX, HUD_CY, 338, 404, 134, 198);
  const rightSweptWing = annularSectorPath(HUD_CX, HUD_CY, 338, 404, -26, 36);
  const topYellowAccent = arcStrokePath(HUD_CX, HUD_CY, 223, 270, 344);
  const yellowTip = polarToCartesian(HUD_CX, HUD_CY, 223, 344);

  const rightWhiteBracket = arcStrokePath(HUD_CX, HUD_CY, 225, -16, 46);
  const leftWhiteBracket = arcStrokePath(HUD_CX, HUD_CY, 225, 128, 212);
  const bottomTrimArc = arcStrokePath(HUD_CX, HUD_CY, 276, 56, 124);
  const outerTopTrim = arcStrokePath(HUD_CX, HUD_CY, 356, 224, 316);

  return (
    <DepthLayer preset="background" zPx={-46} className="hud-full-layer" ariaHidden>
      <svg className="hud-svg-canvas" viewBox={`0 0 ${HUD_WIDTH} ${HUD_HEIGHT}`} fill="none">
        <defs>
          <linearGradient id="hudWingFadeL" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(245, 245, 240, 0.09)" />
            <stop offset="55%" stopColor="rgba(245, 245, 240, 0.03)" />
            <stop offset="100%" stopColor="rgba(245, 245, 240, 0.005)" />
          </linearGradient>
          <linearGradient id="hudWingFadeR" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(245, 245, 240, 0.08)" />
            <stop offset="55%" stopColor="rgba(245, 245, 240, 0.025)" />
            <stop offset="100%" stopColor="rgba(245, 245, 240, 0.005)" />
          </linearGradient>
          <filter id="hudSoftGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outermost atmospheric perimeter circle */}
        <circle cx={HUD_CX} cy={HUD_CY} r={386} stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
        <path d={outerTopTrim} stroke="var(--aegis-ring-stroke)" strokeWidth="1" strokeDasharray="2 6" />

        {/* Rotating fine technical dashed ring */}
        <circle
          cx={HUD_CX}
          cy={HUD_CY}
          r={298}
          stroke="var(--aegis-ring-stroke)"
          strokeWidth="0.9"
          strokeDasharray="2 12"
          className={motionEnabled ? "hud-spin-slow" : undefined}
        />

        {/* Swept translucent side wing frames (100% concentric around HUD_CX, HUD_CY) */}
        <path
          d={leftSweptWing}
          fill="url(#hudWingFadeL)"
          stroke="var(--aegis-ring-stroke)"
          strokeWidth="1.25"
        />
        <path
          d={rightSweptWing}
          fill="url(#hudWingFadeR)"
          stroke="var(--aegis-ring-stroke)"
          strokeWidth="1.25"
        />

        {/* Subtle radial anchor lines connecting swept wings to mid-ring */}
        <line x1={124} y1={360} x2={146} y2={360} stroke="var(--aegis-ring-stroke)" strokeWidth="1.4" />
        <line x1={814} y1={360} x2={836} y2={360} stroke="var(--aegis-ring-stroke)" strokeWidth="1.4" />

        {/* 360-degree precision optical bezel tick ring */}
        <g opacity="0.72">
          {BEZEL_TICKS.map((t) => (
            <line
              key={t.angle}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.isMajor ? "rgba(245, 245, 240, 0.7)" : "rgba(245, 245, 240, 0.25)"}
              strokeWidth={t.isMajor ? "1.3" : "0.8"}
            />
          ))}
        </g>

        {/* Center Bezel Base & Glowing Luminous Accent Arcs */}
        <circle cx={HUD_CX} cy={HUD_CY} r={220} stroke="rgba(245, 245, 240, 0.24)" strokeWidth="1" />
        <path
          d={topYellowAccent}
          stroke="var(--aegis-accent)"
          strokeWidth="2.6"
          strokeLinecap="round"
          filter="url(#hudSoftGlow)"
        />
        <circle cx={yellowTip.x} cy={yellowTip.y} r="3.4" fill="var(--aegis-accent)" filter="url(#hudSoftGlow)" />

        <path
          d={rightWhiteBracket}
          stroke="rgba(248, 249, 245, 0.92)"
          strokeWidth="3.6"
          strokeLinecap="round"
          filter="url(#hudSoftGlow)"
        />
        <path
          d={leftWhiteBracket}
          stroke="rgba(248, 249, 245, 0.92)"
          strokeWidth="3.6"
          strokeLinecap="round"
          filter="url(#hudSoftGlow)"
        />
        <path d={bottomTrimArc} stroke="var(--aegis-ring-stroke)" strokeWidth="1.2" />

        {/* Hollow yellow pointer triangle at 12 o'clock */}
        <polygon
          points={`${HUD_CX},${HUD_CY - 208} ${HUD_CX - 11},${HUD_CY - 190} ${HUD_CX + 11},${HUD_CY - 190}`}
          fill="rgba(229, 232, 59, 0.08)"
          stroke="var(--aegis-accent)"
          strokeWidth="1.5"
        />

        {/* Fine '+' technical crosshairs matching reference corners */}
        <g stroke="var(--aegis-ring-stroke)" strokeWidth="1.2">
          <path d="M648 80h10M653 75v10" />
          <path d="M294 616h10M299 611v10" />
          <path d="M684 610h10M689 605v10" />
          <path d="M254 114h8M258 110v8" />
        </g>
      </svg>
    </DepthLayer>
  );
}
