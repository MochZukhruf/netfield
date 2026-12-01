import {
  applyScreenOrientation,
  clamp,
  eulerToRotationMatrix,
  relativeTiltDegrees,
  type Mat3,
  type Vec2
} from "./motionMath";

export interface OrientationSample {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
}

/**
 * Stores neutral device pose in memory only (never persisted remotely — UI-13)
 * and computes screen-rotation-corrected relative normalized tilt in [-1, 1] (UI-04).
 */
export class CalibrationStore {
  private neutralMat: Mat3 | null = null;
  private screenAngleDeg = 0;

  public isCalibrated(): boolean {
    return this.neutralMat !== null;
  }

  public getScreenAngle(): number {
    return this.screenAngleDeg;
  }

  public setScreenAngle(angleDeg: number): void {
    const normalized = Number.isFinite(angleDeg) ? ((angleDeg % 360) + 360) % 360 : 0;
    if (normalized !== this.screenAngleDeg) {
      this.screenAngleDeg = normalized;
      // Clear neutral pose so the next valid sensor sample recalibrates cleanly for the new orientation
      this.neutralMat = null;
    }
  }

  public reset(): void {
    this.neutralMat = null;
  }

  public captureNeutral(sample: OrientationSample, screenAngleDeg = this.screenAngleDeg): boolean {
    if (!this.isValidSample(sample)) {
      return false;
    }
    this.screenAngleDeg = Number.isFinite(screenAngleDeg) ? ((screenAngleDeg % 360) + 360) % 360 : 0;
    const rawMat = eulerToRotationMatrix(sample.alpha ?? 0, sample.beta as number, sample.gamma as number);
    this.neutralMat = applyScreenOrientation(rawMat, this.screenAngleDeg);
    return true;
  }

  public computeNormalizedTilt(sample: OrientationSample, fullScaleDeg = 22): Vec2 | null {
    if (!this.isValidSample(sample)) {
      return null;
    }
    const rawMat = eulerToRotationMatrix(sample.alpha ?? 0, sample.beta as number, sample.gamma as number);
    const screenCorrected = applyScreenOrientation(rawMat, this.screenAngleDeg);

    if (!this.neutralMat) {
      this.neutralMat = screenCorrected;
      return { x: 0, y: 0 };
    }

    const delta = relativeTiltDegrees(this.neutralMat, screenCorrected);
    const range = Math.max(5, fullScaleDeg);
    return {
      x: clamp(delta.x / range, -1, 1),
      y: clamp(delta.y / range, -1, 1)
    };
  }

  private isValidSample(sample: OrientationSample): boolean {
    return (
      typeof sample.beta === "number" &&
      Number.isFinite(sample.beta) &&
      typeof sample.gamma === "number" &&
      Number.isFinite(sample.gamma)
    );
  }
}
