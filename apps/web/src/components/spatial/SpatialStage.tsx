"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useSpatialInput } from "./SpatialProvider";

interface SpatialStageProps {
  children: ReactNode;
  ariaLabel?: string;
}

/**
 * Provides the stable outer viewport container (used for pointer normalization — UI-02)
 * and the inner preserve-3d scene rotated exclusively via CSS custom properties (UI-06).
 */
export function SpatialStage({ children, ariaLabel = "Spatial command overview" }: SpatialStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const { snapshot, attachStage } = useSpatialInput();

  useEffect(() => {
    attachStage(viewportRef.current);
    return () => attachStage(null);
  }, [attachStage]);

  const isFlat = snapshot.mode === "off" || snapshot.reducedMotion;

  return (
    <section
      ref={viewportRef}
      className="spatial-stage-viewport"
      aria-label={ariaLabel}
      data-spatial-mode={snapshot.mode}
    >
      <div className="spatial-stage-scene" data-spatial-flat={isFlat ? "true" : "false"}>
        {children}
      </div>
    </section>
  );
}
