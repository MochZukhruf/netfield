import type { Vec2 } from "./motionMath";

export type SpatialMode = "auto" | "cursor" | "gyro" | "off";
export type ActiveInputSource = "none" | "cursor" | "gyro";

/**
 * Arbitrates between pointer and hardware orientation inputs so they never compete (UI-05).
 * Respects prefers-reduced-motion when set to off (UI-09).
 */
export class InputArbiter {
  private mode: SpatialMode = "auto";
  private lastSource: ActiveInputSource = "none";

  constructor(initialMode: SpatialMode = "auto") {
    this.mode = initialMode;
  }

  public getMode(): SpatialMode {
    return this.mode;
  }

  public setMode(mode: SpatialMode): void {
    this.mode = mode;
    if (mode === "off") {
      this.lastSource = "none";
    } else if (mode === "cursor") {
      this.lastSource = "cursor";
    } else if (mode === "gyro") {
      this.lastSource = "gyro";
    }
  }

  public getActiveSource(): ActiveInputSource {
    if (this.mode === "off") return "none";
    return this.lastSource;
  }

  public acceptCursor(vec: Vec2): Vec2 | null {
    if (this.mode === "off" || this.mode === "gyro") {
      return null;
    }
    this.lastSource = "cursor";
    return vec;
  }

  public acceptGyro(vec: Vec2): Vec2 | null {
    if (this.mode === "off" || this.mode === "cursor") {
      return null;
    }
    this.lastSource = "gyro";
    return vec;
  }
}
