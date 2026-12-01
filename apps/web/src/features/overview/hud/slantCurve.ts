/**
 * Exact cubic Hermite slant curve extracted from EndfieldHUD UIScrollCellSlantEffect
 * (WatchPanel_PC/Content/WatchNode/canvas_watch/RightBottomNode/ScrollView).
 */
export interface HermiteKey {
  time: number;
  value: number;
  inSlope: number;
  outSlope: number;
}

export const RIGHT_WING_SLANT_KEYS: readonly HermiteKey[] = [
  { time: 0, value: 0, inSlope: 1.4037046, outSlope: 1.4037046 },
  { time: 0.5654386, value: 0.7937088, inSlope: 0.3237031, outSlope: 0.3237031 },
  { time: 0.9020386, value: 0.5391388, inSlope: -0.7562984, outSlope: -0.7562984 }
];

export function sampleHermiteCurve(keys: readonly HermiteKey[], tRaw: number): number {
  if (keys.length === 0) return 0;
  if (keys.length === 1) return keys[0].value;
  const t = Math.min(keys[keys.length - 1].time, Math.max(keys[0].time, tRaw));

  let seg = 0;
  for (let i = 0; i < keys.length - 1; i++) {
    if (t <= keys[i + 1].time) {
      seg = i;
      break;
    }
  }
  const k0 = keys[seg];
  const k1 = keys[seg + 1];
  const dt = Math.max(1e-6, k1.time - k0.time);
  const u = (t - k0.time) / dt;
  const u2 = u * u;
  const u3 = u2 * u;

  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  return h00 * k0.value + h10 * dt * k0.outSlope + h01 * k1.value + h11 * dt * k1.inSlope;
}

export interface RightWingRowPose {
  topPct: number;
  leftPct: number;
  rotateDeg: number;
  skewDeg: number;
  opacity: number;
}

/**
 * Computes a right-wing tile row's position & slant along the circular Watch rim
 * using the EndfieldHUD UIScrollCellSlantEffect Hermite curve.
 * @param index Row index (0 = top .. totalRows - 1 = bottom)
 * @param totalRows Number of rows (default 5)
 * @param scrollOffset Normalized vertical scroll offset in [-0.6, 0.6]
 */
export function evaluateRightWingRowPose(
  index: number,
  totalRows: number,
  scrollOffset = 0
): RightWingRowPose {
  const stepPct = 13.0;
  const baseTopPct = 21.8 + (index - scrollOffset) * stepPct;
  // Map vertical position into [0 (bottom), 1 (top)] normalized curve parameter
  const topBound = 20.5;
  const bottomBound = 76.5;
  const normalizedT = 1 - (baseTopPct - topBound) / (bottomBound - topBound);
  const clampedT = Math.min(0.95, Math.max(0, normalizedT));

  const bulge = sampleHermiteCurve(RIGHT_WING_SLANT_KEYS, clampedT);
  // Base left hugs the circular bezel (74.6%) and bulges outward up to 80.5% at mid-arc
  const leftPct = 74.6 + bulge * 7.2;

  // Tangent angle along the circular arc: top leans slightly CCW (-5.5deg), bottom CW (+5.5deg)
  const centerDelta = (baseTopPct - 47.8) / 28;
  const rotateDeg = Math.max(-7.5, Math.min(7.5, centerDelta * 5.6));
  const skewDeg = Math.max(-4.5, Math.min(7.5, 2.0 - centerDelta * 4.4));

  // Subtle edge fade when scrolling rows near top/bottom clip limits
  let opacity = 1;
  if (baseTopPct < 19) opacity = Math.max(0.28, 1 - (19 - baseTopPct) / 14);
  else if (baseTopPct > 77) opacity = Math.max(0.28, 1 - (baseTopPct - 77) / 14);

  return {
    topPct: Number(baseTopPct.toFixed(2)),
    leftPct: Number(leftPct.toFixed(2)),
    rotateDeg: Number(rotateDeg.toFixed(2)),
    skewDeg: Number(skewDeg.toFixed(2)),
    opacity: Number(opacity.toFixed(2))
  };
}
