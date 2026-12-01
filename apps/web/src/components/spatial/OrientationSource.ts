import { CalibrationStore, type OrientationSample } from "./CalibrationStore";
import type { Vec2 } from "./motionMath";

export type OrientationStatus =
  | "idle"
  | "requesting"
  | "active"
  | "denied"
  | "unsupported"
  | "unavailable";

export interface OrientationSourceCallbacks {
  onTilt: (normalized: Vec2) => void;
  onStatusChange: (status: OrientationStatus, detail?: string) => void;
}

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

/**
 * Manages hardware DeviceOrientationEvent lifecycle safely (UI-03, UI-04, UI-10, UI-13):
 * - Never auto-prompts on page load.
 * - Calls requestPermission() directly inside user click handler when supported.
 * - Detects missing/invalid sensor streams within a bounded timeout and falls back cleanly.
 */
export class OrientationSource {
  private calibration: CalibrationStore;
  private callbacks: OrientationSourceCallbacks;
  private status: OrientationStatus = "idle";
  private listening = false;
  private receivedValidSample = false;
  private timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private lastSample: OrientationSample | null = null;
  private readonly availabilityTimeoutMs: number;

  constructor(
    calibration: CalibrationStore,
    callbacks: OrientationSourceCallbacks,
    availabilityTimeoutMs = 2500
  ) {
    this.calibration = calibration;
    this.callbacks = callbacks;
    this.availabilityTimeoutMs = availabilityTimeoutMs;
  }

  public getStatus(): OrientationStatus {
    return this.status;
  }

  public requiresExplicitPermission(): boolean {
    if (typeof window === "undefined") return false;
    const ctor = (window as unknown as { DeviceOrientationEvent?: DeviceOrientationEventWithPermission })
      .DeviceOrientationEvent;
    return typeof ctor?.requestPermission === "function";
  }

  public isSupported(): boolean {
    return typeof window !== "undefined" && "DeviceOrientationEvent" in window;
  }

  /**
   * Must be invoked directly from a user gesture (click/tap) for iOS/iPadOS Safari compatibility.
   */
  public async enableFromUserGesture(): Promise<OrientationStatus> {
    if (!this.isSupported()) {
      this.updateStatus("unsupported", "DeviceOrientationEvent is not supported by this browser.");
      return this.status;
    }

    const ctor = (window as unknown as { DeviceOrientationEvent?: DeviceOrientationEventWithPermission })
      .DeviceOrientationEvent;

    if (typeof ctor?.requestPermission === "function") {
      this.updateStatus("requesting", "Waiting for motion sensor permission...");
      try {
        const result = await ctor.requestPermission();
        if (result !== "granted") {
          this.updateStatus("denied", "Motion permission denied; using cursor/flat fallback.");
          return this.status;
        }
      } catch {
        this.updateStatus("denied", "Motion permission request failed; using cursor/flat fallback.");
        return this.status;
      }
    }

    this.startListening();
    return this.status;
  }

  public recalibrate(): boolean {
    if (!this.lastSample) {
      this.calibration.reset();
      return false;
    }
    return this.calibration.captureNeutral(this.lastSample, this.readScreenAngle());
  }

  public stop(): void {
    if (this.timeoutHandle !== null) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
    if (this.listening && typeof window !== "undefined") {
      window.removeEventListener("deviceorientation", this.handleOrientation);
      window.removeEventListener("orientationchange", this.handleScreenRotation);
      if (window.screen?.orientation && typeof window.screen.orientation.removeEventListener === "function") {
        window.screen.orientation.removeEventListener("change", this.handleScreenRotation);
      }
    }
    this.listening = false;
    this.receivedValidSample = false;
  }

  public destroy(): void {
    this.stop();
    this.calibration.reset();
  }

  private startListening(): void {
    this.stop();
    if (typeof window === "undefined") return;

    this.calibration.setScreenAngle(this.readScreenAngle());
    this.calibration.reset();
    this.receivedValidSample = false;
    this.listening = true;

    window.addEventListener("deviceorientation", this.handleOrientation, { passive: true });
    window.addEventListener("orientationchange", this.handleScreenRotation, { passive: true });
    if (window.screen?.orientation && typeof window.screen.orientation.addEventListener === "function") {
      window.screen.orientation.addEventListener("change", this.handleScreenRotation);
    }

    this.timeoutHandle = setTimeout(() => {
      if (!this.receivedValidSample && this.listening) {
        this.stop();
        this.updateStatus(
          "unavailable",
          "No valid orientation sensor events received within timeout; falling back to cursor/flat."
        );
      }
    }, this.availabilityTimeoutMs);
  }

  private handleOrientation = (event: DeviceOrientationEvent): void => {
    const sample: OrientationSample = {
      alpha: event.alpha,
      beta: event.beta,
      gamma: event.gamma
    };

    const norm = this.calibration.computeNormalizedTilt(sample);
    if (!norm) {
      return;
    }

    this.lastSample = sample;
    if (!this.receivedValidSample) {
      this.receivedValidSample = true;
      if (this.timeoutHandle !== null) {
        clearTimeout(this.timeoutHandle);
        this.timeoutHandle = null;
      }
      this.updateStatus("active", "Orientation stream active (local-only processing).");
    }

    this.callbacks.onTilt(norm);
  };

  private handleScreenRotation = (): void => {
    this.calibration.setScreenAngle(this.readScreenAngle());
  };

  private readScreenAngle(): number {
    if (typeof window === "undefined") return 0;
    if (typeof window.screen?.orientation?.angle === "number") {
      return window.screen.orientation.angle;
    }
    const legacy = (window as unknown as { orientation?: number }).orientation;
    return typeof legacy === "number" ? legacy : 0;
  }

  private updateStatus(status: OrientationStatus, detail?: string): void {
    this.status = status;
    this.callbacks.onStatusChange(status, detail);
  }
}
