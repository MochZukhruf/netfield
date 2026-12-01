import type { CSSProperties, ReactNode } from "react";

export type DepthLayerPreset = "background" | "grid" | "workspace" | "hud";

const PRESET_Z_PX: Record<DepthLayerPreset, number> = {
  background: -50,
  grid: -20,
  workspace: 0,
  hud: 22
};

interface DepthLayerProps {
  preset?: DepthLayerPreset;
  zPx?: number;
  className?: string;
  children?: ReactNode;
  ariaHidden?: boolean;
}

export function DepthLayer({
  preset = "workspace",
  zPx,
  className = "",
  children,
  ariaHidden
}: DepthLayerProps) {
  const depth = zPx ?? PRESET_Z_PX[preset];
  const style = { "--layer-z": `${depth}px` } as CSSProperties;

  return (
    <div
      className={`spatial-layer ${className}`.trim()}
      style={style}
      data-depth-layer={preset}
      aria-hidden={ariaHidden}
    >
      {children}
    </div>
  );
}
