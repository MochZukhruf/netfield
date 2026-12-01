/**
 * Shared polar geometry for the 960x720 concentric EndfieldHUD-style circular interface.
 * Angle convention: 0 deg = 3 o'clock, 90 deg = 6 o'clock (bottom),
 * 180 deg = 9 o'clock (left), 270 deg = 12 o'clock (top).
 */

export const HUD_WIDTH = 960;
export const HUD_HEIGHT = 720;
export const HUD_CX = 480;
export const HUD_CY = 360;
export const LENS_RADIUS = 210;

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
 * Generates an exact SVG path for a true curved annular ring sector between rInner and rOuter
 * from startDeg to endDeg (clockwise in screen coordinates).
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
