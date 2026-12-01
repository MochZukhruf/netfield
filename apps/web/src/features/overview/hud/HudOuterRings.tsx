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
  const r1 = 228;
  const r2 = isMajor ? 239 : isMid ? 235 : 231;
  const p1 = polarToCartesian(HUD_CX, HUD_CY, r1, angle);
  const p2 = polarToCartesian(HUD_CX, HUD_CY, r2, angle);
  return { angle, isMajor, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
});

/**
 * Iconic parallel ribbon-bus data wires connecting each left curved sector (R=258)
 * cleanly into the center optical bezel (R=236) — exact signature detail of EndfieldHUD & Endfield.
 */
const LEFT_BUS_ANGLES = [210, 190, 170, 149];

function ribbonWirePath(angleDeg: number, offsetDeg: number): string {
  const a1 = angleDeg + offsetDeg;
  const a2 = angleDeg + offsetDeg * 0.55;
  const pOuter = polarToCartesian(HUD_CX, HUD_CY, 260, a1);
  const pMid1 = polarToCartesian(HUD_CX, HUD_CY, 250, a1);
  const pMid2 = polarToCartesian(HUD_CX, HUD_CY, 244, a2);
  const pInner = polarToCartesian(HUD_CX, HUD_CY, 234, a2);
  return `M ${pOuter.x} ${pOuter.y} L ${pMid1.x} ${pMid1.y} L ${pMid2.x} ${pMid2.y} L ${pInner.x} ${pInner.y}`;
}

/**
 * Component 1: Exact EndfieldHUD concentric circular framework — 360-deg precision ticks,
 * parallel ribbon-bus connector wires, glowing white optical bezel brackets, yellow orbital progress arc,
 * swept translucent side wing frames, and technical '+' markers.
 */
export function HudOuterRings({ motionEnabled }: HudOuterRingsProps) {
  const leftSweptWing = annularSectorPath(HUD_CX, HUD_CY, 374, 438, 134, 198);
  const rightSweptWing = annularSectorPath(HUD_CX, HUD_CY, 374, 438, -26, 36);
  const topYellowAccent = arcStrokePath(HUD_CX, HUD_CY, 236, 268, 344);
  const yellowTip = polarToCartesian(HUD_CX, HUD_CY, 236, 344);

  const rightWhiteBracket = arcStrokePath(HUD_CX, HUD_CY, 238, -16, 48);
  const leftWhiteBracket = arcStrokePath(HUD_CX, HUD_CY, 238, 126, 214);
  const bottomTrimArc = arcStrokePath(HUD_CX, HUD_CY, 290, 56, 124);
  const outerTopTrim = arcStrokePath(HUD_CX, HUD_CY, 382, 224, 316);

  return (
    <DepthLayer preset="background" zPx={-46} className="hud-full-layer" ariaHidden>
      <svg className="hud-svg-canvas" viewBox={`0 0 ${HUD_WIDTH} ${HUD_HEIGHT}`} fill="none">
        <defs>
          <linearGradient id="hudWingFadeL" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(245, 245, 240, 0.08)" />
            <stop offset="55%" stopColor="rgba(245, 245, 240, 0.025)" />
            <stop offset="100%" stopColor="rgba(245, 245, 240, 0.004)" />
          </linearGradient>
          <linearGradient id="hudWingFadeR" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(245, 245, 240, 0.075)" />
            <stop offset="55%" stopColor="rgba(245, 245, 240, 0.02)" />
            <stop offset="100%" stopColor="rgba(245, 245, 240, 0.004)" />
          </linearGradient>
          <filter id="hudSoftGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outermost atmospheric perimeter circle */}
        <circle cx={HUD_CX} cy={HUD_CY} r={418} stroke="var(--aegis-ring-stroke-soft)" strokeWidth="1" />
        <path d={outerTopTrim} stroke="var(--aegis-ring-stroke)" strokeWidth="1" strokeDasharray="2 6" />

        {/* Rotating fine technical dashed orbital ring */}
        <circle
          cx={HUD_CX}
          cy={HUD_CY}
          r={316}
          stroke="var(--aegis-ring-stroke)"
          strokeWidth="0.9"
          strokeDasharray="2 12"
          className={motionEnabled ? "hud-spin-slow" : undefined}
        />

        {/* Swept translucent side wing frames */}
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

        {/* Iconic parallel ribbon-bus connector wires between Left 4 Sectors and Center Bezel */}
        <g stroke="rgba(232, 236, 232, 0.45)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          {LEFT_BUS_ANGLES.map((deg) => (
            <g key={deg}>
              <path d={ribbonWirePath(deg, -1.7)} />
              <path d={ribbonWirePath(deg, 0)} stroke="rgba(245, 245, 240, 0.68)" />
              <path d={ribbonWirePath(deg, 1.7)} />
            </g>
          ))}
        </g>

        {/* 360-degree precision optical bezel tick ring */}
        <g opacity="0.74">
          {BEZEL_TICKS.map((t) => (
            <line
              key={t.angle}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.isMajor ? "rgba(245, 245, 240, 0.72)" : "rgba(245, 245, 240, 0.25)"}
              strokeWidth={t.isMajor ? "1.35" : "0.8"}
            />
          ))}
        </g>

        {/* Center Bezel Base & Glowing Luminous Accent Arcs */}
        <circle cx={HUD_CX} cy={HUD_CY} r={232} stroke="rgba(245, 245, 240, 0.26)" strokeWidth="1.1" />
        <path
          d={topYellowAccent}
          stroke="var(--aegis-accent)"
          strokeWidth="2.8"
          strokeLinecap="round"
          filter="url(#hudSoftGlow)"
        />
        <circle cx={yellowTip.x} cy={yellowTip.y} r="3.6" fill="var(--aegis-accent)" filter="url(#hudSoftGlow)" />

        <path
          d={rightWhiteBracket}
          stroke="rgba(248, 249, 245, 0.94)"
          strokeWidth="3.8"
          strokeLinecap="round"
          filter="url(#hudSoftGlow)"
        />
        <path
          d={leftWhiteBracket}
          stroke="rgba(248, 249, 245, 0.94)"
          strokeWidth="3.8"
          strokeLinecap="round"
          filter="url(#hudSoftGlow)"
        />
        <path d={bottomTrimArc} stroke="var(--aegis-ring-stroke)" strokeWidth="1.25" />

        {/* Hollow yellow pointer triangle at 12 o'clock */}
        <polygon
          points={`${HUD_CX},${HUD_CY - 220} ${HUD_CX - 12},${HUD_CY - 201} ${HUD_CX + 12},${HUD_CY - 201}`}
          fill="rgba(229, 232, 59, 0.1)"
          stroke="var(--aegis-accent)"
          strokeWidth="1.5"
        />

        {/* Technical '+' crosshairs */}
        <g stroke="var(--aegis-ring-stroke)" strokeWidth="1.2">
          <path d="M700 84h10M705 79v10" />
          <path d="M308 656h10M313 651v10" />
          <path d="M736 648h10M741 643v10" />
          <path d="M262 118h8M266 114v8" />
        </g>
      </svg>
    </DepthLayer>
  );
}
