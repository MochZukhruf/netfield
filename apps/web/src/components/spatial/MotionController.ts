import { CalibrationStore } from "./CalibrationStore";
import { InputArbiter, type ActiveInputSource, type SpatialMode } from "./InputArbiter";
import {
  DEFAULT_MAX_ANGLE_DEG,
  DEFAULT_TAU_SEC,
  SETTLE_EPSILON,
  normalizedToRotation,
  smoothValue,
  type RotationTarget
} from "./motionMath";
import { OrientationSource, type OrientationStatus } from "./OrientationSource";
import { PointerSource } from "./PointerSource";

export interface MotionControllerSnapshot {
  mode: SpatialMode;
  activeSource: ActiveInputSource;
  orientationStatus: OrientationStatus;
  orientationDetail: string;
  maxAngleDeg: number;
  reducedMotion: boolean;
  isRunningLoop: boolean;
}

type SnapshotListener = (snapshot: MotionControllerSnapshot) => void;

/**
 * Single-rAF spatial motion engine decoupled from React render cycles (ADR-0002 / UI-10).
 * Writes CSS custom properties directly to the target stage node; pauses on hidden/settled.
 */
export class MotionController {
  private arbiter: InputArbiter;
  private calibration: CalibrationStore;
  private pointer: PointerSource;
  private orientation: OrientationSource;

  private stageEl: HTMLElement | null = null;
  private rafId: number | null = null;
  private lastFrameMs: number | null = null;

  private current: RotationTarget = { rotateX: 0, rotateY: 0 };
  private target: RotationTarget = { rotateX: 0, rotateY: 0 };

  private maxAngleDeg = DEFAULT_MAX_ANGLE_DEG;
  private tauSec = DEFAULT_TAU_SEC;
  private reducedMotion = false;
  private orientationDetail = "Gyro idle — click Enable Gyro to request hardware sensor access.";

  private listeners = new Set<SnapshotListener>();

  constructor(options?: { reducedMotion?: boolean; orientationTimeoutMs?: number }) {
    this.reducedMotion = Boolean(options?.reducedMotion);
    this.arbiter = new InputArbiter(this.reducedMotion ? "off" : "auto");
    this.calibration = new CalibrationStore();

    this.pointer = new PointerSource({
      onMove: (norm) => {
        const accepted = this.arbiter.acceptCursor(norm);
        if (!accepted) return;
        this.target = normalizedToRotation(accepted, this.maxAngleDeg);
        this.ensureLoop();
      },
      onLeave: () => {
        if (this.arbiter.getActiveSource() === "cursor") {
          this.target = { rotateX: 0, rotateY: 0 };
          this.ensureLoop();
        }
      }
    });

    this.orientation = new OrientationSource(
      this.calibration,
      {
        onTilt: (norm) => {
          const accepted = this.arbiter.acceptGyro(norm);
          if (!accepted) return;
          this.target = normalizedToRotation(accepted, this.maxAngleDeg);
          this.ensureLoop();
        },
        onStatusChange: (_status, detail) => {
          if (detail) {
            this.orientationDetail = detail;
          }
          this.emit();
        }
      },
      options?.orientationTimeoutMs
    );

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): MotionControllerSnapshot {
    return {
      mode: this.arbiter.getMode(),
      activeSource: this.arbiter.getActiveSource(),
      orientationStatus: this.orientation.getStatus(),
      orientationDetail: this.orientationDetail,
      maxAngleDeg: this.maxAngleDeg,
      reducedMotion: this.reducedMotion,
      isRunningLoop: this.rafId !== null
    };
  }

  public attachStage(viewportElement: HTMLElement | null): void {
    this.pointer.detach();
    this.stageEl = viewportElement;
    if (viewportElement) {
      this.pointer.attach(viewportElement);
      this.applyCssVars();
    }
  }

  public setMode(mode: SpatialMode): void {
    this.arbiter.setMode(mode);
    if (mode === "off") {
      this.target = { rotateX: 0, rotateY: 0 };
      this.current = { rotateX: 0, rotateY: 0 };
      this.stopLoop();
      this.applyCssVars();
    } else if (mode === "cursor") {
      this.orientation.stop();
    }
    this.emit();
  }

  public setMaxAngle(angleDeg: number): void {
    const clamped = Math.min(8, Math.max(1, Number.isFinite(angleDeg) ? angleDeg : DEFAULT_MAX_ANGLE_DEG));
    this.maxAngleDeg = clamped;
    this.emit();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.setMode("off");
    } else {
      this.emit();
    }
  }

  public async enableGyroFromUserGesture(): Promise<OrientationStatus> {
    if (this.arbiter.getMode() === "off" || this.arbiter.getMode() === "cursor") {
      this.arbiter.setMode("auto");
    }
    const status = await this.orientation.enableFromUserGesture();
    this.emit();
    return status;
  }

  public recalibrateGyro(): boolean {
    const ok = this.orientation.recalibrate();
    this.target = { rotateX: 0, rotateY: 0 };
    this.ensureLoop();
    this.emit();
    return ok;
  }

  public destroy(): void {
    this.stopLoop();
    this.pointer.detach();
    this.orientation.destroy();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
    this.listeners.clear();
    this.stageEl = null;
  }

  private handleVisibilityChange = (): void => {
    if (typeof document !== "undefined" && document.hidden) {
      this.stopLoop();
      this.emit();
    }
  };

  private ensureLoop(): void {
    if (this.arbiter.getMode() === "off") return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (this.rafId !== null) return;
    if (typeof requestAnimationFrame !== "function") return;

    this.lastFrameMs = null;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastFrameMs = null;
  }

  private tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.arbiter.getMode() === "off" || (typeof document !== "undefined" && document.hidden)) {
      return;
    }

    const dtSec = this.lastFrameMs === null ? 0.016 : (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;

    this.current.rotateX = smoothValue(this.current.rotateX, this.target.rotateX, dtSec, this.tauSec);
    this.current.rotateY = smoothValue(this.current.rotateY, this.target.rotateY, dtSec, this.tauSec);

    this.applyCssVars();

    const dx = Math.abs(this.target.rotateX - this.current.rotateX);
    const dy = Math.abs(this.target.rotateY - this.current.rotateY);

    if (dx > SETTLE_EPSILON || dy > SETTLE_EPSILON) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.current.rotateX = this.target.rotateX;
      this.current.rotateY = this.target.rotateY;
      this.applyCssVars();
      this.lastFrameMs = null;
    }
  };

  private applyCssVars(): void {
    if (!this.stageEl) return;
    this.stageEl.style.setProperty("--spatial-rx", `${this.current.rotateX.toFixed(3)}deg`);
    this.stageEl.style.setProperty("--spatial-ry", `${this.current.rotateY.toFixed(3)}deg`);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
