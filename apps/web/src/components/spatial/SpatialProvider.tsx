"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import type { SpatialMode } from "./InputArbiter";
import { MotionController, type MotionControllerSnapshot } from "./MotionController";
import type { OrientationStatus } from "./OrientationSource";

interface SpatialContextValue {
  snapshot: MotionControllerSnapshot;
  attachStage: (element: HTMLElement | null) => void;
  setMode: (mode: SpatialMode) => void;
  setMaxAngle: (deg: number) => void;
  enableGyroFromUserGesture: () => Promise<OrientationStatus>;
  recalibrateGyro: () => boolean;
}

const SpatialContext = createContext<SpatialContextValue | null>(null);

const INITIAL_SNAPSHOT: MotionControllerSnapshot = {
  mode: "auto",
  activeSource: "none",
  orientationStatus: "idle",
  orientationDetail: "Gyro idle — click Enable Gyro to request hardware sensor access.",
  maxAngleDeg: 4,
  reducedMotion: false,
  isRunningLoop: false
};

export function SpatialProvider({ children }: { children: ReactNode }) {
  const controllerRef = useRef<MotionController | null>(null);
  const [snapshot, setSnapshot] = useState<MotionControllerSnapshot>(INITIAL_SNAPSHOT);

  if (!controllerRef.current) {
    controllerRef.current = new MotionController();
  }

  useEffect(() => {
    const controller = controllerRef.current!;
    const unsubscribe = controller.subscribe((next) => {
      setSnapshot(next);
    });

    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      const media = window.matchMedia("(prefers-reduced-motion: reduce)");
      controller.setReducedMotion(media.matches);
      const onChange = (event: MediaQueryListEvent) => {
        controller.setReducedMotion(event.matches);
      };
      media.addEventListener("change", onChange);
      return () => {
        media.removeEventListener("change", onChange);
        unsubscribe();
        controller.destroy();
      };
    }

    return () => {
      unsubscribe();
      controller.destroy();
    };
  }, []);

  const attachStage = useCallback((el: HTMLElement | null) => {
    controllerRef.current?.attachStage(el);
  }, []);

  const setMode = useCallback((mode: SpatialMode) => {
    controllerRef.current?.setMode(mode);
  }, []);

  const setMaxAngle = useCallback((deg: number) => {
    controllerRef.current?.setMaxAngle(deg);
  }, []);

  const enableGyroFromUserGesture = useCallback(async () => {
    if (!controllerRef.current) return "unsupported" as OrientationStatus;
    return controllerRef.current.enableGyroFromUserGesture();
  }, []);

  const recalibrateGyro = useCallback(() => {
    return controllerRef.current?.recalibrateGyro() ?? false;
  }, []);

  const value = useMemo<SpatialContextValue>(
    () => ({
      snapshot,
      attachStage,
      setMode,
      setMaxAngle,
      enableGyroFromUserGesture,
      recalibrateGyro
    }),
    [snapshot, attachStage, setMode, setMaxAngle, enableGyroFromUserGesture, recalibrateGyro]
  );

  return <SpatialContext.Provider value={value}>{children}</SpatialContext.Provider>;
}

export function useSpatialInput(): SpatialContextValue {
  const ctx = useContext(SpatialContext);
  if (!ctx) {
    throw new Error("useSpatialInput must be used within SpatialProvider");
  }
  return ctx;
}
