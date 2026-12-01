import { normalizePointer, type Vec2 } from "./motionMath";

export interface PointerSourceCallbacks {
  onMove: (normalized: Vec2) => void;
  onLeave: () => void;
}

/**
 * Tracks pointer position relative to a stable viewport/stage container (never the rotated element).
 * Ignores touch pointers so touch scrolling never triggers accidental tilt (UI-02).
 */
export class PointerSource {
  private element: HTMLElement | null = null;
  private callbacks: PointerSourceCallbacks;

  constructor(callbacks: PointerSourceCallbacks) {
    this.callbacks = callbacks;
  }

  public attach(element: HTMLElement): void {
    this.detach();
    this.element = element;
    element.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    element.addEventListener("pointerleave", this.handlePointerLeave, { passive: true });
    element.addEventListener("pointercancel", this.handlePointerLeave, { passive: true });
  }

  public detach(): void {
    if (!this.element) return;
    this.element.removeEventListener("pointermove", this.handlePointerMove);
    this.element.removeEventListener("pointerleave", this.handlePointerLeave);
    this.element.removeEventListener("pointercancel", this.handlePointerLeave);
    this.element = null;
  }

  private handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerType === "touch") {
      return;
    }
    if (!this.element) return;
    const rect = this.element.getBoundingClientRect();
    const norm = normalizePointer(event.clientX, event.clientY, rect);
    this.callbacks.onMove(norm);
  };

  private handlePointerLeave = (): void => {
    this.callbacks.onLeave();
  };
}
