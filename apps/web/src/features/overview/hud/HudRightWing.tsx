"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { WorkspaceDefinition } from "@/lib/workspaces";
import { HudGlyph } from "./HudGlyph";
import { isPointInsideMapCircle } from "./worldMapEngine";

/**
 * Exact 1920x1080 row anchor table aligned with WatchPanel_PC scene.json,
 * shifted +34px cleanly outside the circular bezel so tiles never collide with the white rim on 4:3 iPads.
 */
const SCENE_ROWS = [
  { xPx: 1388, yPx: 354 }, // Row 1
  { xPx: 1422, yPx: 480 }, // Row 2 (peak right bulge)
  { xPx: 1406, yPx: 606 }, // Row 3
  { xPx: 1360, yPx: 730 }, // Row 4
  { xPx: 1304, yPx: 852 }, // Row 5
  { xPx: 1236, yPx: 972 }  // Row 6 (peeking & fading cleanly at bottom!)
] as const;

const MAX_SCROLL_PX = 128;

function sampleSceneRowX(yPx: number): number {
  for (let i = 0; i < SCENE_ROWS.length - 1; i++) {
    const a = SCENE_ROWS[i];
    const b = SCENE_ROWS[i + 1];
    if (yPx <= b.yPx || i === SCENE_ROWS.length - 2) {
      const t = Math.max(-0.5, Math.min(1.5, (yPx - a.yPx) / (b.yPx - a.yPx)));
      return a.xPx + (b.xPx - a.xPx) * t;
    }
  }
  return SCENE_ROWS[0].xPx;
}

export function HudRightWing({
  rows,
  activeModuleHref,
  onOpenModule,
  onRecalibrate,
  onToggleTheme
}: {
  rows: WorkspaceDefinition[][];
  activeModuleHref?: string | null;
  onOpenModule?: (href: string) => void;
  onRecalibrate?: () => void;
  onToggleTheme?: () => void;
}) {
  const [scrollPx, setScrollPx] = useState(0);
  const scrollRef = useRef(0);
  const markerRef = useRef<HTMLButtonElement | null>(null);
  const velocityRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const suppressedClickRef = useRef(false);

  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    lastY: number;
    lastTime: number;
    startScroll: number;
    dragging: boolean;
  } | null>(null);

  const stopInertia = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopInertia(), [stopInertia]);

  const startInertia = useCallback(() => {
    stopInertia();
    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;
      velocityRef.current *= Math.exp(-dt * 8.5);
      const next = Math.max(0, Math.min(MAX_SCROLL_PX, scrollRef.current + velocityRef.current * dt));
      scrollRef.current = next;
      setScrollPx(next);

      if (Math.abs(velocityRef.current) > 8 && next > 0 && next < MAX_SCROLL_PX) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        velocityRef.current = 0;
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [stopInertia]);

  // Unified trackpad / mouse-wheel routing (Logitech Combo Touch, Apple Trackpad, Windows wheel):
  // - Inside the circular World Map disc -> TacticalLensMap zooms the map (we do NOT scroll).
  // - Outside the circular World Map disc in landscape Watch mode -> smoothly scrolls the right-wing menu rail!
  // - In portrait stacked layout -> returns early so native vertical page scroll works cleanly.
  useEffect(() => {
    const onWindowWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey) return;
      if (document.body.dataset.hudModalOpen === "true") return;

      // Never hijack scrolling if cursor is inside the circular lens (World Map or Display/Events pane)
      const lens = document.getElementById("hud-lens");
      if (lens && isPointInsideMapCircle(e.clientX, e.clientY, lens.getBoundingClientRect())) {
        return;
      }

      // Only intercept for curved right-wing rail when in landscape Watch mode (scroll marker visible)
      const marker = markerRef.current;
      if (!marker || window.getComputedStyle(marker).display === "none") {
        return;
      }

      const rawDelta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY * 0.65;
      if (Math.abs(rawDelta) < 0.25) return;

      e.preventDefault();
      stopInertia();
      const clampedStep = Math.sign(rawDelta) * Math.min(64, Math.abs(rawDelta));
      const next = Math.max(0, Math.min(MAX_SCROLL_PX, scrollRef.current + clampedStep));
      if (next !== scrollRef.current) {
        scrollRef.current = next;
        setScrollPx(next);
      }
    };

    window.addEventListener("wheel", onWindowWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWindowWheel);
  }, [stopInertia]);

  // iPad / Android tablet touch drag-scroll (with smart tap-vs-drag discrimination!)
  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    stopInertia();
    velocityRef.current = 0;
    suppressedClickRef.current = false;
    dragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: performance.now(),
      startScroll: scrollRef.current,
      dragging: false
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const totalDy = e.clientY - drag.startY;
    if (!drag.dragging && Math.abs(totalDy) >= 8) {
      drag.dragging = true;
      suppressedClickRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
    }
    if (!drag.dragging) return;
    e.stopPropagation();

    const now = performance.now();
    const dt = Math.max(0.004, (now - drag.lastTime) / 1000);
    const stepDy = e.clientY - drag.lastY;
    velocityRef.current = velocityRef.current * 0.55 + (-stepDy / dt) * 0.45;
    drag.lastY = e.clientY;
    drag.lastTime = now;

    // Subtle rubber-band clamp feel inside [0..MAX_SCROLL_PX]
    const raw = drag.startScroll - totalDy * 1.15;
    const clamped = Math.max(0, Math.min(MAX_SCROLL_PX, raw));
    scrollRef.current = clamped;
    setScrollPx(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (drag.dragging) {
      if (performance.now() - drag.lastTime < 80 && Math.abs(velocityRef.current) > 25) {
        startInertia();
      }
      // Reset suppressedClick shortly after pointerup's click dispatch window
      window.setTimeout(() => {
        suppressedClickRef.current = false;
      }, 60);
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLElement>) => {
    if (suppressedClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressedClickRef.current = false;
    }
  };

  const toggleScrollPage = () => {
    stopInertia();
    const next = scrollRef.current < MAX_SCROLL_PX * 0.5 ? MAX_SCROLL_PX : 0;
    scrollRef.current = next;
    setScrollPx(next);
  };

  const isScrolledDown = scrollPx >= MAX_SCROLL_PX * 0.5;

  return (
    <div
      className="hud-right-viewport"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragRef.current = null;
        suppressedClickRef.current = false;
      }}
      onClickCapture={handleClickCapture}
    >
      <nav className="hud-right-wing" aria-label="Tactical menu tiles">
        {rows.map((pair, idx) => {
          const baseY = SCENE_ROWS[idx]?.yPx ?? 354 + idx * 126;
          const yPx = baseY - scrollPx;
          const xPx = sampleSceneRowX(yPx);
          const rotDeg = ((yPx - 540) / 360) * 3.6;

          return (
            <div
              className="hud-tile-row"
              key={pair[0].code}
              style={{
                left: `${((xPx / 1920) * 100).toFixed(2)}%`,
                top: `${((yPx / 1080) * 100).toFixed(2)}%`,
                transform: `rotate(${rotDeg.toFixed(2)}deg)`
              }}
            >
              {pair.map((ws) => (
                <Link
                  key={ws.code}
                  href={ws.href}
                  className="hud-module"
                  data-modal-active={activeModuleHref === ws.href ? "true" : "false"}
                  draggable={false}
                  title={ws.subtitle}
                  onClick={(e) => {
                    if (
                      onOpenModule &&
                      !e.metaKey &&
                      !e.ctrlKey &&
                      !e.shiftKey &&
                      !e.altKey &&
                      e.button === 0
                    ) {
                      e.preventDefault();
                      onOpenModule(ws.href);
                    }
                  }}
                >
                  <span className="hud-module-ghost" aria-hidden="true" />
                  <span className="hud-module-plate" aria-hidden="true" />
                  <span className="hud-module-aim" aria-hidden="true" />
                  <span className="hud-module-content">
                    <HudGlyph name={ws.icon} />
                    <span>{ws.title}</span>
                  </span>
                </Link>
              ))}
            </div>
          );
        })}

        {/* Peeking 6th utility row (swipe up or tap scroll diamond on iPad/tablet!) */}
        {(() => {
          const yPx = SCENE_ROWS[5].yPx - scrollPx;
          const xPx = sampleSceneRowX(yPx);
          const rotDeg = ((yPx - 540) / 360) * 3.6;
          return (
            <div
              className="hud-tile-row hud-tile-row-peek"
              style={{
                left: `${((xPx / 1920) * 100).toFixed(2)}%`,
                top: `${((yPx / 1080) * 100).toFixed(2)}%`,
                transform: `rotate(${rotDeg.toFixed(2)}deg)`
              }}
            >
              <button type="button" className="hud-module" onClick={onRecalibrate} title="Recalibrate gyro/tilt">
                <span className="hud-module-ghost" aria-hidden="true" />
                <span className="hud-module-plate" aria-hidden="true" />
                <span className="hud-module-aim" aria-hidden="true" />
                <span className="hud-module-content">
                  <HudGlyph name="sliders" />
                  <span>Calibrate</span>
                </span>
              </button>
              <button type="button" className="hud-module" onClick={onToggleTheme} title="Switch theme">
                <span className="hud-module-ghost" aria-hidden="true" />
                <span className="hud-module-plate" aria-hidden="true" />
                <span className="hud-module-aim" aria-hidden="true" />
                <span className="hud-module-content">
                  <HudGlyph name="radar" />
                  <span>Theme</span>
                </span>
              </button>
            </div>
          );
        })()}
      </nav>

      {/* Interactive touch-friendly scroll pill/diamond (tap on iPad/tablet to reveal lower utility row) */}
      <button
        ref={markerRef}
        type="button"
        className="hud-right-scroll-marker"
        data-scrolled={isScrolledDown ? "true" : "false"}
        aria-label={isScrolledDown ? "Scroll tactical menu tiles up" : "Scroll tactical menu tiles down"}
        onClick={toggleScrollPage}
      >
        <span className="hud-right-scroll-line" aria-hidden="true" />
        <i className="hud-right-scroll-diamond" aria-hidden="true" />
      </button>
    </div>
  );
}
