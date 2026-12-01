/**
 * Shared polar geometry for the 960x720 concentric EndfieldHUD-style circular interface.
 * Angle convention: 0 deg = 3 o'clock, 90 deg = 6 o'clock (bottom),
 * 180 deg = 9 o'clock (left), 270 deg = 12 o'clock (top).
 */

export const HUD_WIDTH = 960;
export const HUD_HEIGHT = 720;
export const HUD_CX = 480;
export const HUD_CY = 360;
export const LENS_RADIUS = 212;

const DEG_TO_RAD = Math.PI / 180;

export interface Point2D {
  x: number;
  y: number;
}

export function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number): Point2D {
  const rad = angleDeg * DEG_TO_RAD;
  return {
    x: Number((cx + radius * Math.cos(rad)).toFixed(2)),
    y: Number((cy + radius * Math.sin(rad)).toFixed(2))
  };
}

/**
 * Generates an SVG path for a curved annular ring sector with smooth rounded corners
 * (quadratic corner fillets at all 4 vertices for a true machined acrylic-glass Endfield feel).
 */
export function roundedAnnularSectorPath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number,
  cornerRadius = 7
): string {
  const cr = Math.min(cornerRadius, (rOuter - rInner) * 0.35);
  const outerPadDeg = (cr / rOuter) * (180 / Math.PI);
  const innerPadDeg = (cr / rInner) * (180 / Math.PI);

  const pOuterStartCorner = polarToCartesian(cx, cy, rOuter, startDeg);
  const pOuterStart = polarToCartesian(cx, cy, rOuter, startDeg + outerPadDeg);
  const pOuterEnd = polarToCartesian(cx, cy, rOuter, endDeg - outerPadDeg);
  const pOuterEndCorner = polarToCartesian(cx, cy, rOuter, endDeg);

  const pRightOuter = polarToCartesian(cx, cy, rOuter - cr, endDeg);
  const pRightInner = polarToCartesian(cx, cy, rInner + cr, endDeg);

  const pInnerEndCorner = polarToCartesian(cx, cy, rInner, endDeg);
  const pInnerEnd = polarToCartesian(cx, cy, rInner, endDeg - innerPadDeg);
  const pInnerStart = polarToCartesian(cx, cy, rInner, startDeg + innerPadDeg);
  const pInnerStartCorner = polarToCartesian(cx, cy, rInner, startDeg);

  const pLeftInner = polarToCartesian(cx, cy, rInner + cr, startDeg);
  const pLeftOuter = polarToCartesian(cx, cy, rOuter - cr, startDeg);

  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;

  return [
    `M ${pOuterStart.x} ${pOuterStart.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${pOuterEnd.x} ${pOuterEnd.y}`,
    `Q ${pOuterEndCorner.x} ${pOuterEndCorner.y} ${pRightOuter.x} ${pRightOuter.y}`,
    `L ${pRightInner.x} ${pRightInner.y}`,
    `Q ${pInnerEndCorner.x} ${pInnerEndCorner.y} ${pInnerEnd.x} ${pInnerEnd.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${pInnerStart.x} ${pInnerStart.y}`,
    `Q ${pInnerStartCorner.x} ${pInnerStartCorner.y} ${pLeftInner.x} ${pLeftInner.y}`,
    `L ${pLeftOuter.x} ${pLeftOuter.y}`,
    `Q ${pOuterStartCorner.x} ${pOuterStartCorner.y} ${pOuterStart.x} ${pOuterStart.y}`,
    "Z"
  ].join(" ");
}

/**
 * Generates an exact sharp annular sector path (used for swept background wing frames).
 */
export function annularSectorPath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number
): string {
  const outerStart = polarToCartesian(cx, cy, rOuter, startDeg);
  const outerEnd = polarToCartesian(cx, cy, rOuter, endDeg);
  const innerEnd = polarToCartesian(cx, cy, rInner, endDeg);
  const innerStart = polarToCartesian(cx, cy, rInner, startDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
    "Z"
  ].join(" ");
}

/**
 * Generates a single circular arc stroke path from startDeg to endDeg.
 */
export function arcStrokePath(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToCartesian(cx, cy, radius, startDeg);
  const end = polarToCartesian(cx, cy, radius, endDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}
