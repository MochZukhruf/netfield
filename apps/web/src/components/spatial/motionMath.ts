/**
 * Pure math utilities for the AEGIS local spatial motion engine (ADR-0002 / UI-02..UI-07).
 * All processing runs strictly on-device with zero network transmission (UI-13).
 */

export type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number
];

export interface Vec2 {
  x: number;
  y: number;
}

export interface RotationTarget {
  rotateX: number;
  rotateY: number;
}

export const DEFAULT_MAX_ANGLE_DEG = 4;
export const HARD_MAX_ANGLE_DEG = 8;
export const DEFAULT_TAU_SEC = 0.12;
export const MAX_DT_SEC = 0.1;
export const SETTLE_EPSILON = 0.002;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

export function normalizePointer(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRectReadOnly, "left" | "top" | "width" | "height">
): Vec2 {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY) || rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0 };
  }
  const x = clamp((2 * (clientX - rect.left)) / rect.width - 1, -1, 1);
  const y = clamp((2 * (clientY - rect.top)) / rect.height - 1, -1, 1);
  return { x, y };
}

export function applyDeadZone(value: number, deadZone: number): number {
  const dz = clamp(deadZone, 0, 0.5);
  const absVal = Math.abs(value);
  if (absVal <= dz) return 0;
  const scaled = (absVal - dz) / (1 - dz);
  return Math.sign(value) * clamp(scaled, 0, 1);
}

export function normalizedToRotation(
  norm: Vec2,
  maxAngleDeg = DEFAULT_MAX_ANGLE_DEG,
  deadZone = 0.03
): RotationTarget {
  const amp = clamp(maxAngleDeg, 0, HARD_MAX_ANGLE_DEG);
  const nx = applyDeadZone(clamp(norm.x, -1, 1), deadZone);
  const ny = applyDeadZone(clamp(norm.y, -1, 1), deadZone);
  return {
    rotateX: -ny * amp,
    rotateY: nx * amp
  };
}

/**
 * Frame-rate-independent exponential smoothing (Section 7.3).
 * dt is capped at MAX_DT_SEC so tab resume never produces sudden jumps.
 */
export function smoothValue(current: number, target: number, dtSec: number, tauSec = DEFAULT_TAU_SEC): number {
  if (!Number.isFinite(current) || !Number.isFinite(target)) return 0;
  const dt = clamp(dtSec, 0, MAX_DT_SEC);
  if (dt <= 0) return current;
  const tau = Math.max(0.01, tauSec);
  const factor = 1 - Math.exp(-dt / tau);
  return current + (target - current) * factor;
}

/**
 * Converts W3C DeviceOrientation Euler angles (Z-X'-Y'' intrinsic: alpha, beta, gamma in degrees)
 * into a 3x3 rotation matrix, avoiding wrap-around discontinuities during subtraction (UI-04).
 */
export function eulerToRotationMatrix(alphaDeg: number, betaDeg: number, gammaDeg: number): Mat3 {
  const a = (Number.isFinite(alphaDeg) ? alphaDeg : 0) * DEG_TO_RAD;
  const b = (Number.isFinite(betaDeg) ? betaDeg : 0) * DEG_TO_RAD;
  const g = (Number.isFinite(gammaDeg) ? gammaDeg : 0) * DEG_TO_RAD;

  const cA = Math.cos(a);
  const sA = Math.sin(a);
  const cB = Math.cos(b);
  const sB = Math.sin(b);
  const cG = Math.cos(g);
  const sG = Math.sin(g);

  return [
    cA * cG - sA * sB * sG, -cB * sA, cA * sG + cG * sA * sB,
    cG * sA + cA * sB * sG,  cA * cB, sA * sG - cA * cG * sB,
    -cB * sG,                sB,      cB * cG
  ];
}

export function multiplyMat3(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],

    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],

    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8]
  ];
}

export function transposeMat3(m: Mat3): Mat3 {
  return [
    m[0], m[3], m[6],
    m[1], m[4], m[7],
    m[2], m[5], m[8]
  ];
}

/**
 * Applies screen rotation correction around the screen Z axis (0, 90, 180, 270 deg).
 */
export function applyScreenOrientation(deviceMat: Mat3, screenAngleDeg: number): Mat3 {
  const rad = -(Number.isFinite(screenAngleDeg) ? screenAngleDeg : 0) * DEG_TO_RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const screenRot: Mat3 = [
    c, -s, 0,
    s,  c, 0,
    0,  0, 1
  ];
  return multiplyMat3(deviceMat, screenRot);
}

/**
 * Computes relative pitch (Y tilt) and roll (X tilt) in degrees between a neutral reference pose
 * and the current pose via R_rel = R_neutral^T * R_current.
 */
export function relativeTiltDegrees(neutralMat: Mat3, currentMat: Mat3): Vec2 {
  const rel = multiplyMat3(transposeMat3(neutralMat), currentMat);
  // Extract small-to-moderate pitch/roll robustly from relative rotation matrix
  const pitchRad = Math.asin(clamp(rel[7], -1, 1));
  const rollRad = Math.atan2(-rel[6], rel[8]);
  return {
    x: rollRad * RAD_TO_DEG,
    y: pitchRad * RAD_TO_DEG
  };
}
