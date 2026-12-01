import { afterEach, describe, expect, it, vi } from "vitest";
import { CalibrationStore } from "@/components/spatial/CalibrationStore";
import { InputArbiter } from "@/components/spatial/InputArbiter";
import { MotionController } from "@/components/spatial/MotionController";
import {
  normalizePointer,
  normalizedToRotation,
  smoothValue
} from "@/components/spatial/motionMath";
import { OrientationSource } from "@/components/spatial/OrientationSource";

describe("Spatial motion math & calibration (AEG-004 / AEG-005)", () => {
  it("normalizes pointer coordinates relative to stable rect and clamps bounds (UI-02)", () => {
    const rect = { left: 100, top: 50, width: 400, height: 200 };
    expect(normalizePointer(300, 150, rect)).toEqual({ x: 0, y: 0 });
    expect(normalizePointer(500, 250, rect)).toEqual({ x: 1, y: 1 });
    expect(normalizePointer(-500, -500, rect)).toEqual({ x: -1, y: -1 });
  });

  it("maps normalized coords to rotateX=-y*A, rotateY=x*A with 8-deg hard cap (UI-06/07)", () => {
    const rot = normalizedToRotation({ x: 1, y: -1 }, 4, 0);
    expect(rot.rotateX).toBeCloseTo(4, 5);
    expect(rot.rotateY).toBeCloseTo(4, 5);

    const capped = normalizedToRotation({ x: 1, y: 1 }, 45, 0);
    expect(capped.rotateX).toBeCloseTo(-8, 5);
    expect(capped.rotateY).toBeCloseTo(8, 5);
  });

  it("caps dt in exponential smoother so background tab restore never jumps (UI-07)", () => {
    const normalStep = smoothValue(0, 4, 0.016, 0.12);
    const hugeDtStep = smoothValue(0, 4, 15.0, 0.12);
    const maxAllowedStep = smoothValue(0, 4, 0.1, 0.12);
    expect(normalStep).toBeGreaterThan(0);
    expect(normalStep).toBeLessThan(4);
    expect(hugeDtStep).toBeCloseTo(maxAllowedStep, 6);
  });

  it("handles orientation calibration, wrap-around alpha, screen rotation, and invalid samples (UI-04)", () => {
    const store = new CalibrationStore();
    expect(store.computeNormalizedTilt({ alpha: 0, beta: null, gamma: 10 })).toBeNull();
    expect(store.computeNormalizedTilt({ alpha: 0, beta: Number.NaN, gamma: 10 })).toBeNull();

    // First valid sample establishes neutral pose -> zero tilt
    expect(store.computeNormalizedTilt({ alpha: 359, beta: 40, gamma: 0 })).toEqual({ x: 0, y: 0 });

    // Small physical roll across alpha 359 -> 1 boundary remains smooth & bounded
    const tilted = store.computeNormalizedTilt({ alpha: 1, beta: 40, gamma: 11 }, 22);
    expect(tilted).not.toBeNull();
    expect(Math.abs(tilted!.x)).toBeGreaterThan(0.1);
    expect(Math.abs(tilted!.x)).toBeLessThanOrEqual(1);

    // Changing screen orientation clears neutral pose for clean recalibration
    store.setScreenAngle(90);
    expect(store.isCalibrated()).toBe(false);
    expect(store.computeNormalizedTilt({ alpha: 1, beta: 40, gamma: 11 })).toEqual({ x: 0, y: 0 });
    expect(store.isCalibrated()).toBe(true);
  });

  it("arbitrates modes cleanly without competing cursor and gyro transforms (UI-05)", () => {
    const arbiter = new InputArbiter("auto");
    expect(arbiter.acceptCursor({ x: 0.4, y: 0 })).toEqual({ x: 0.4, y: 0 });
    expect(arbiter.getActiveSource()).toBe("cursor");

    expect(arbiter.acceptGyro({ x: 0.2, y: 0.1 })).toEqual({ x: 0.2, y: 0.1 });
    expect(arbiter.getActiveSource()).toBe("gyro");

    arbiter.setMode("cursor");
    expect(arbiter.acceptGyro({ x: 0.5, y: 0.5 })).toBeNull();

    arbiter.setMode("off");
    expect(arbiter.acceptCursor({ x: 0.5, y: 0.5 })).toBeNull();
    expect(arbiter.getActiveSource()).toBe("none");
  });
});

describe("OrientationSource permission & timeout fallbacks (AEG-005 / UI-03)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("falls back cleanly when requestPermission is denied and never prompts on construction", async () => {
    const requestPermission = vi.fn().mockResolvedValue("denied");
    const orig = (window as unknown as { DeviceOrientationEvent?: unknown }).DeviceOrientationEvent;
    (window as unknown as { DeviceOrientationEvent: unknown }).DeviceOrientationEvent = {
      requestPermission
    };

    try {
      const statuses: string[] = [];
      const source = new OrientationSource(new CalibrationStore(), {
        onTilt: vi.fn(),
        onStatusChange: (s) => statuses.push(s)
      });

      expect(requestPermission).not.toHaveBeenCalled();
      const result = await source.enableFromUserGesture();
      expect(requestPermission).toHaveBeenCalledTimes(1);
      expect(result).toBe("denied");
      expect(statuses).toContain("denied");
      source.destroy();
    } finally {
      (window as unknown as { DeviceOrientationEvent?: unknown }).DeviceOrientationEvent = orig;
    }
  });

  it("reports unavailable after bounded timeout when no valid orientation events arrive", async () => {
    vi.useFakeTimers();
    const orig = (window as unknown as { DeviceOrientationEvent?: unknown }).DeviceOrientationEvent;
    (window as unknown as { DeviceOrientationEvent: unknown }).DeviceOrientationEvent = function MockDOE() {};

    try {
      const statuses: string[] = [];
      const source = new OrientationSource(
        new CalibrationStore(),
        {
          onTilt: vi.fn(),
          onStatusChange: (s) => statuses.push(s)
        },
        300
      );

      await source.enableFromUserGesture();
      vi.advanceTimersByTime(350);

      expect(source.getStatus()).toBe("unavailable");
      expect(statuses).toContain("unavailable");
      source.destroy();
    } finally {
      (window as unknown as { DeviceOrientationEvent?: unknown }).DeviceOrientationEvent = orig;
    }
  });
});

describe("MotionController lifecycle, CSS transforms & hidden pause (AEG-004 / AEG-006 / UI-10)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("updates CSS custom properties on mouse pointermove, ignores touch, resets on leave, and pauses on hidden", () => {
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const stage = document.createElement("div");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      right: 200,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });

    const controller = new MotionController();
    controller.attachStage(stage);

    // Touch pointermove must be ignored (UI-02)
    const touchEvt = new Event("pointermove") as PointerEvent;
    Object.defineProperties(touchEvt, {
      pointerType: { value: "touch" },
      clientX: { value: 200 },
      clientY: { value: 0 }
    });
    stage.dispatchEvent(touchEvt);
    expect(rafQueue.length).toBe(0);

    // Mouse pointermove schedules single rAF and updates CSS vars
    const mouseEvt = new Event("pointermove") as PointerEvent;
    Object.defineProperties(mouseEvt, {
      pointerType: { value: "mouse" },
      clientX: { value: 200 },
      clientY: { value: 0 }
    });
    stage.dispatchEvent(mouseEvt);
    expect(rafQueue.length).toBe(1);

    // Run one frame -> CSS custom properties updated
    rafQueue.shift()!(100);
    expect(stage.style.getPropertyValue("--spatial-rx")).not.toBe("0.000deg");
    expect(stage.style.getPropertyValue("--spatial-ry")).not.toBe("0.000deg");

    // Simulate document.hidden -> pauses active rAF loop (UI-10)
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cancelSpy).toHaveBeenCalled();

    // Restore visibility, trigger pointerleave -> returns neutral
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    stage.dispatchEvent(new Event("pointerleave"));
    for (let i = 0; i < 40 && rafQueue.length > 0; i++) {
      rafQueue.shift()!(200 + i * 50);
    }
    expect(stage.style.getPropertyValue("--spatial-rx")).toBe("0.000deg");
    expect(stage.style.getPropertyValue("--spatial-ry")).toBe("0.000deg");

    controller.destroy();
  });
});
