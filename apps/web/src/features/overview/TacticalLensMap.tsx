"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "@/components/security/ThemeProvider";
import {
  clampCamera,
  compileWorldMapCache,
  DEFAULT_WORLD_CAMERA,
  findCountryAt,
  formatCoordinates,
  isPointInsideMapCircle,
  renderWorldMapPinsOverlay,
  renderWorldMapTerrainRaster,
  screenToWorld,
  shortestDeltaX,
  SYNTHETIC_MAP_PINS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type CompiledWorldMapCache,
  type WorldMapCamera,
  type WorldMapCountriesData,
  type WorldMapTerrainData
} from "./hud/worldMapEngine";

interface SectorPreset {
  code: string;
  label: string;
  camera: WorldMapCamera;
}

const SECTOR_PRESETS: SectorPreset[] = [
  { code: "APAC", label: "East Asia", camera: DEFAULT_WORLD_CAMERA },
  { code: "IDN", label: "Indonesia", camera: { centerX: 0.822, centerY: 0.515, zoom: 4.1 } },
  { code: "AMER", label: "North America", camera: { centerX: 0.228, centerY: 0.285, zoom: 2.8 } },
  { code: "EMEA", label: "Europe", camera: { centerX: 0.532, centerY: 0.222, zoom: 3.6 } }
];

const BUFFER_PAD = 180;

let cachedCountries: WorldMapCountriesData | null = null;
let cachedTerrain: WorldMapTerrainData | null = null;
let cachedCompiled: CompiledWorldMapCache | null = null;

interface RasterSnapshot {
  canvas: HTMLCanvasElement;
  camera: WorldMapCamera;
  viewportSize: number;
  pad: number;
  dpr: number;
  focusedId: string | null;
  dark: boolean;
}

interface PinchState {
  startDist: number;
  startMidX: number;
  startMidY: number;
  startCam: WorldMapCamera;
}

/**
 * Interactive EndfieldHUD-style Tactical World Map powered by Natural Earth 1:10m country polygons
 * and NOAA ETOPO 2022 bathymetric/elevation relief contours.
 *
 * Full desktop + iPad/tablet multi-touch navigation:
 * - 1-finger / mouse drag pan with 120fps GPU offscreen raster blitting & kinetic inertia
 * - 2-finger pinch-to-zoom + simultaneous 2-finger pan (iPad / Android tablet touchscreens)
 * - Double-tap zoom in & tap-any-country smooth glide focus
 * - Desktop wheel zoom anchored at cursor + tactile +/-/reset/sector buttons
 */
export function TacticalLensMap() {
  const { theme } = useTheme();
  const dark = theme !== "light";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const zoomTextRef = useRef<HTMLSpanElement | null>(null);
  const regionTextRef = useRef<HTMLDivElement | null>(null);
  const coordsTextRef = useRef<HTMLDivElement | null>(null);

  const [presetIdx, setPresetIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [readout, setReadout] = useState(() => ({
    zoom: `${DEFAULT_WORLD_CAMERA.zoom.toFixed(1)}×`,
    region: "APAC · WORLD",
    coords: formatCoordinates(DEFAULT_WORLD_CAMERA.centerX, DEFAULT_WORLD_CAMERA.centerY)
  }));

  const cameraRef = useRef<WorldMapCamera>({ ...DEFAULT_WORLD_CAMERA });
  const targetRef = useRef<WorldMapCamera | null>(null);
  const velocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const snapshotRef = useRef<RasterSnapshot | null>(null);
  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const darkRef = useRef<boolean>(dark);
  darkRef.current = dark;

  // Multi-touch pointer registry for 2-finger pinch-to-zoom on iPad / tablet
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<PinchState | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    startCam: WorldMapCamera;
    moved: boolean;
  } | null>(null);

  const updateTelemetryDom = useCallback((cam: WorldMapCamera, syncState = false) => {
    const displayZoom = targetRef.current ? targetRef.current.zoom : cam.zoom;
    const zoomStr = `${displayZoom.toFixed(1)}×`;
    const coordsStr = formatCoordinates(cam.centerX, cam.centerY);
    const focused = cachedCountries
      ? findCountryAt(cam.centerX * WORLD_WIDTH, cam.centerY * WORLD_HEIGHT, cachedCountries.countries)
      : null;
    const regionStr = focused ? `${focused.id} · ${focused.name.toUpperCase()}` : "GLOBAL OCEAN";

    if (zoomTextRef.current && zoomTextRef.current.textContent !== zoomStr) {
      zoomTextRef.current.textContent = zoomStr;
    }
    if (regionTextRef.current && regionTextRef.current.textContent !== regionStr) {
      regionTextRef.current.textContent = regionStr;
    }
    if (coordsTextRef.current && coordsTextRef.current.textContent !== coordsStr) {
      coordsTextRef.current.textContent = coordsStr;
    }
    if (syncState) {
      setReadout({ zoom: zoomStr, region: regionStr, coords: coordsStr });
    }
    return focused?.id ?? null;
  }, []);

  const getViewportSize = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    return Math.max(240, Math.round(rect?.width || 560));
  }, []);

  const bakeOffscreenRaster = useCallback(
    (cam: WorldMapCamera, forceFocusId?: string | null) => {
      if (typeof document === "undefined") return null;
      const viewportSize = getViewportSize();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pad = BUFFER_PAD;
      const totalCss = viewportSize + pad * 2;
      const totalPx = Math.round(totalCss * dpr);

      let snap = snapshotRef.current;
      if (!snap) {
        const off = document.createElement("canvas");
        snap = {
          canvas: off,
          camera: { ...cam },
          viewportSize,
          pad,
          dpr,
          focusedId: null,
          dark: darkRef.current
        };
        snapshotRef.current = snap;
      }

      if (snap.canvas.width !== totalPx || snap.canvas.height !== totalPx) {
        snap.canvas.width = totalPx;
        snap.canvas.height = totalPx;
      }

      let offCtx: CanvasRenderingContext2D | null = null;
      try {
        offCtx = snap.canvas.getContext("2d");
      } catch {
        return null;
      }
      if (!offCtx) return null;

      const focusedId =
        forceFocusId !== undefined
          ? forceFocusId
          : cachedCountries
            ? findCountryAt(cam.centerX * WORLD_WIDTH, cam.centerY * WORLD_HEIGHT, cachedCountries.countries)?.id ?? null
            : null;

      offCtx.save();
      offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderWorldMapTerrainRaster(offCtx, viewportSize, pad, cam, cachedCompiled, focusedId, darkRef.current);
      offCtx.restore();

      snap.camera = { ...cam };
      snap.viewportSize = viewportSize;
      snap.pad = pad;
      snap.dpr = dpr;
      snap.focusedId = focusedId;
      snap.dark = darkRef.current;
      return snap;
    },
    [getViewportSize]
  );

  const paintFrame = useCallback(
    (allowRebake: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      let ctx: CanvasRenderingContext2D | null = null;
      try {
        ctx = canvas.getContext("2d");
      } catch {
        return;
      }
      if (!ctx) return;

      const cam = cameraRef.current;
      const size = getViewportSize();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetPx = Math.round(size * dpr);
      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }

      let snap = snapshotRef.current;
      const needsInitial = !snap || snap.viewportSize !== size || snap.dark !== darkRef.current;

      if (needsInitial) {
        snap = bakeOffscreenRaster(cam);
      } else if (snap) {
        const scaleRatio = cam.zoom / snap.camera.zoom;
        const dxWorldPx = shortestDeltaX(snap.camera.centerX, cam.centerX) * size * cam.zoom;
        const dyWorldPx = (cam.centerY - snap.camera.centerY) * (size * 0.5) * cam.zoom;
        const padMargin = snap.pad * scaleRatio - 28;
        const outOfBounds =
          Math.abs(dxWorldPx) > padMargin ||
          Math.abs(dyWorldPx) > padMargin ||
          scaleRatio > 1.45 ||
          scaleRatio < 0.68;

        if (outOfBounds || allowRebake) {
          snap = bakeOffscreenRaster(cam);
        }
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = darkRef.current ? "#1d1f20" : "#cdd1cc";
      ctx.fillRect(0, 0, size, size);

      if (snap) {
        const scaleRatio = cam.zoom / snap.camera.zoom;
        const dxPx = shortestDeltaX(snap.camera.centerX, cam.centerX) * size * cam.zoom;
        const dyPx = (cam.centerY - snap.camera.centerY) * (size * 0.5) * cam.zoom;
        const totalSnapCss = snap.viewportSize + snap.pad * 2;
        const dstSize = totalSnapCss * scaleRatio;
        const dstX = size * 0.5 - dstSize * 0.5 - dxPx;
        const dstY = size * 0.5 - dstSize * 0.5 - dyPx;

        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(snap.canvas, dstX, dstY, dstSize, dstSize);
      }

      renderWorldMapPinsOverlay(ctx, size, cam, SYNTHETIC_MAP_PINS, darkRef.current);
      ctx.restore();
    },
    [bakeOffscreenRaster, getViewportSize]
  );

  const scheduleSettleBake = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      const focusedId = updateTelemetryDom(cameraRef.current, false);
      bakeOffscreenRaster(cameraRef.current, focusedId);
      paintFrame(false);
    }, 110);
  }, [bakeOffscreenRaster, paintFrame, updateTelemetryDom]);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastFrameTimeRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      let keepRunning = false;
      const cur = cameraRef.current;

      if (targetRef.current) {
        const tgt = targetRef.current;
        const alpha = 1 - Math.exp(-dt / 0.085);
        const dx = shortestDeltaX(cur.centerX, tgt.centerX);
        const dy = tgt.centerY - cur.centerY;
        const dz = tgt.zoom - cur.zoom;

        if (Math.abs(dx) < 0.00025 && Math.abs(dy) < 0.00025 && Math.abs(dz) < 0.004) {
          cameraRef.current = clampCamera(tgt);
          targetRef.current = null;
          const focusedId = updateTelemetryDom(cameraRef.current, false);
          bakeOffscreenRaster(cameraRef.current, focusedId);
          paintFrame(false);
        } else {
          cameraRef.current = clampCamera({
            centerX: cur.centerX + dx * alpha,
            centerY: cur.centerY + dy * alpha,
            zoom: cur.zoom + dz * alpha
          });
          updateTelemetryDom(cameraRef.current, false);
          paintFrame(false);
          keepRunning = true;
        }
      } else if (!dragRef.current && !pinchRef.current && (Math.abs(velocityRef.current.vx) > 0.0002 || Math.abs(velocityRef.current.vy) > 0.0002)) {
        const decay = Math.exp(-dt * 6.5);
        velocityRef.current.vx *= decay;
        velocityRef.current.vy *= decay;

        cameraRef.current = clampCamera({
          centerX: cur.centerX + velocityRef.current.vx * dt,
          centerY: cur.centerY + velocityRef.current.vy * dt,
          zoom: cur.zoom
        });
        updateTelemetryDom(cameraRef.current, false);
        paintFrame(false);

        if (Math.abs(velocityRef.current.vx) > 0.00035 || Math.abs(velocityRef.current.vy) > 0.00035) {
          keepRunning = true;
        } else {
          velocityRef.current = { vx: 0, vy: 0 };
          const focusedId = updateTelemetryDom(cameraRef.current, false);
          bakeOffscreenRaster(cameraRef.current, focusedId);
          paintFrame(false);
        }
      } else if (dragRef.current || pinchRef.current) {
        updateTelemetryDom(cameraRef.current, false);
        paintFrame(false);
        keepRunning = true;
      }

      if (keepRunning) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [bakeOffscreenRaster, paintFrame, updateTelemetryDom]);

  useEffect(() => {
    let active = true;

    const rebuildCache = () => {
      if (!active) return;
      cachedCompiled = compileWorldMapCache(cachedCountries, cachedTerrain);
      const focusedId = updateTelemetryDom(cameraRef.current, true);
      bakeOffscreenRaster(cameraRef.current, focusedId);
      paintFrame(false);
    };

    if (cachedCountries && !cachedCompiled) {
      rebuildCache();
    } else if (cachedCompiled) {
      const focusedId = updateTelemetryDom(cameraRef.current, false);
      bakeOffscreenRaster(cameraRef.current, focusedId);
      paintFrame(false);
    }

    if (!cachedCountries && typeof fetch === "function") {
      fetch("/data/worldmap-countries.json")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: WorldMapCountriesData | null) => {
          if (!active || !data) return;
          cachedCountries = data;
          rebuildCache();
        })
        .catch(() => {});
    }
    if (!cachedTerrain && typeof fetch === "function") {
      fetch("/data/worldmap-terrain.json")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: WorldMapTerrainData | null) => {
          if (!active || !data) return;
          cachedTerrain = data;
          rebuildCache();
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, [bakeOffscreenRaster, paintFrame, updateTelemetryDom]);

  useEffect(() => {
    const focusedId = updateTelemetryDom(cameraRef.current, false);
    bakeOffscreenRaster(cameraRef.current, focusedId);
    paintFrame(false);
  }, [dark, bakeOffscreenRaster, paintFrame, updateTelemetryDom]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      bakeOffscreenRaster(cameraRef.current);
      paintFrame(false);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [bakeOffscreenRaster, paintFrame]);

  const animateTo = useCallback(
    (next: WorldMapCamera, immediateTelemetry = false) => {
      const clamped = clampCamera(next);
      velocityRef.current = { vx: 0, vy: 0 };
      targetRef.current = clamped;
      if (immediateTelemetry) {
        updateTelemetryDom(clamped, true);
      }
      startLoop();
    },
    [startLoop, updateTelemetryDom]
  );

  const zoomStep = useCallback(
    (factor: number) => {
      const base = targetRef.current ?? cameraRef.current;
      animateTo({ ...base, zoom: base.zoom * factor }, true);
    },
    [animateTo]
  );

  const beginPinchIfTwoPointers = () => {
    if (pointersRef.current.size !== 2) return false;
    const [p1, p2] = Array.from(pointersRef.current.values());
    const dist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    pinchRef.current = {
      startDist: dist,
      startMidX: (p1.x + p2.x) * 0.5,
      startMidY: (p1.y + p2.y) * 0.5,
      startCam: { ...cameraRef.current }
    };
    dragRef.current = null;
    velocityRef.current = { vx: 0, vy: 0 };
    return true;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect && !isPointInsideMapCircle(e.clientX, e.clientY, rect)) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture unavailable
    }
    targetRef.current = null;
    velocityRef.current = { vx: 0, vy: 0 };
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2 fingers active -> start smooth multi-touch pinch-to-zoom!
    if (beginPinchIfTwoPointers()) {
      setIsDragging(true);
      startLoop();
      return;
    }

    const now = performance.now();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
      startCam: { ...cameraRef.current },
      moved: false
    };
    setIsDragging(true);
    startLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.stopPropagation();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch pinch-to-zoom + 2-finger pan (iPad / Android tablet)
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const rect = containerRef.current?.getBoundingClientRect();
      const size = Math.max(240, rect?.width || 560);
      const dist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;
      const pinch = pinchRef.current;

      const nextZoom = clampCamera({ ...pinch.startCam, zoom: pinch.startCam.zoom * (dist / pinch.startDist) }).zoom;
      const startLocalX = pinch.startMidX - (rect?.left ?? 0);
      const startLocalY = pinch.startMidY - (rect?.top ?? 0);
      const curLocalX = midX - (rect?.left ?? 0);
      const curLocalY = midY - (rect?.top ?? 0);

      const anchorWorld = screenToWorld(startLocalX, startLocalY, size, pinch.startCam);
      const dxCur = (curLocalX - size * 0.5) / (size * nextZoom);
      const dyCur = (curLocalY - size * 0.5) / (size * 0.5 * nextZoom);

      cameraRef.current = clampCamera({
        centerX: anchorWorld.normX - dxCur,
        centerY: anchorWorld.normY - dyCur,
        zoom: nextZoom
      });
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - drag.startX;
    const totalDy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(totalDx, totalDy) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    const size = getViewportSize();
    const now = performance.now();
    const dt = Math.max(0.004, (now - drag.lastTime) / 1000);
    const stepDx = e.clientX - drag.lastX;
    const stepDy = e.clientY - drag.lastY;

    const instVx = -stepDx / (size * drag.startCam.zoom) / dt;
    const instVy = -stepDy / (size * 0.5 * drag.startCam.zoom) / dt;
    velocityRef.current.vx = velocityRef.current.vx * 0.55 + instVx * 0.45;
    velocityRef.current.vy = velocityRef.current.vy * 0.55 + instVy * 0.45;

    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastTime = now;

    cameraRef.current = clampCamera({
      centerX: drag.startCam.centerX - totalDx / (size * drag.startCam.zoom),
      centerY: drag.startCam.centerY - totalDy / (size * 0.5 * drag.startCam.zoom),
      zoom: drag.startCam.zoom
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);

    // Exiting 2-finger pinch gracefully
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) {
        pinchRef.current = null;
        scheduleSettleBake();
      }
      if (pointersRef.current.size === 1) {
        const [remId, remPt] = Array.from(pointersRef.current.entries())[0];
        dragRef.current = {
          pointerId: remId,
          startX: remPt.x,
          startY: remPt.y,
          lastX: remPt.x,
          lastY: remPt.y,
          lastTime: performance.now(),
          startCam: { ...cameraRef.current },
          moved: true
        };
      } else {
        setIsDragging(false);
      }
      return;
    }

    const drag = dragRef.current;
    dragRef.current = null;
    setIsDragging(false);
    if (!drag) return;

    if (!drag.moved) {
      const rect = containerRef.current?.getBoundingClientRect();
      const size = rect?.width || 560;
      const px = e.clientX - (rect?.left ?? 0);
      const py = e.clientY - (rect?.top ?? 0);
      const world = screenToWorld(px, py, size, cameraRef.current);

      const now = performance.now();
      const prevTap = lastTapRef.current;
      // Double-tap on touch/mouse smoothly zooms in 1.5x at tapped coordinate!
      if (prevTap && now - prevTap.time < 280 && Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 28) {
        lastTapRef.current = null;
        animateTo({ centerX: world.normX, centerY: world.normY, zoom: cameraRef.current.zoom * 1.5 }, true);
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        animateTo({ ...cameraRef.current, centerX: world.normX, centerY: world.normY }, false);
      }
    } else {
      if (performance.now() - drag.lastTime > 65) {
        velocityRef.current = { vx: 0, vy: 0 };
        scheduleSettleBake();
      } else {
        startLoop();
      }
    }
  };

  // Native non-passive wheel listener: ONLY zooms when cursor is strictly inside the circular map disc.
  // Prevents page bounce on iPad + Logitech Combo Touch trackpad and leaves outside-circle scrolling free!
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onNativeWheel = (e: WheelEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (!isPointInsideMapCircle(e.clientX, e.clientY, rect)) {
        // Cursor is outside the circular bezel -> do NOT zoom map; let wheel scroll the right menu / page!
        return;
      }

      // Cursor is strictly inside the circular World Map -> zoom cleanly & stop propagation
      e.preventDefault();
      e.stopPropagation();

      const size = rect.width || 560;
      // Trackpad pinch on iPadOS/macOS sets ctrlKey=true with smaller deltaY
      const divisor = e.ctrlKey ? 45 : e.deltaMode === 1 ? 3 : 110;
      const notches = Math.max(-4, Math.min(4, -e.deltaY / divisor));
      if (notches === 0) return;

      targetRef.current = null;
      velocityRef.current = { vx: 0, vy: 0 };

      const prev = cameraRef.current;
      const factor = Math.pow(1.16, notches);
      const nextZoom = clampCamera({ ...prev, zoom: prev.zoom * factor }).zoom;
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const before = screenToWorld(px, py, size, prev);
      const scaleRatio = prev.zoom / nextZoom;
      const dx = (px - size * 0.5) / (size * prev.zoom);
      const dy = (py - size * 0.5) / (size * 0.5 * prev.zoom);

      cameraRef.current = clampCamera({
        centerX: before.normX - dx * scaleRatio,
        centerY: before.normY - dy * scaleRatio,
        zoom: nextZoom
      });

      updateTelemetryDom(cameraRef.current, false);
      paintFrame(false);
      scheduleSettleBake();
    };

    canvas.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onNativeWheel);
  }, [paintFrame, scheduleSettleBake, updateTelemetryDom]);

  const cyclePreset = () => {
    const next = (presetIdx + 1) % SECTOR_PRESETS.length;
    setPresetIdx(next);
    animateTo(SECTOR_PRESETS[next].camera, true);
  };

  return (
    <div
      ref={containerRef}
      className="hud-terrain"
      role="img"
      aria-label="Synthetic lab topology tactical map"
    >
      <canvas
        ref={canvasRef}
        className="hud-worldmap-canvas"
        data-dragging={isDragging ? "true" : "false"}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={(e) => {
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size < 2) pinchRef.current = null;
          if (pointersRef.current.size === 0) {
            dragRef.current = null;
            velocityRef.current = { vx: 0, vy: 0 };
            setIsDragging(false);
          }
        }}
      />

      {/* Center Reticle Crosshair */}
      <svg className="hud-map-crosshair" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <line x1="32" y1="6" x2="32" y2="22" stroke="rgba(255,227,39,0.58)" strokeWidth="1.2" />
        <line x1="32" y1="42" x2="32" y2="58" stroke="rgba(255,227,39,0.58)" strokeWidth="1.2" />
        <line x1="6" y1="32" x2="22" y2="32" stroke="rgba(255,227,39,0.58)" strokeWidth="1.2" />
        <line x1="42" y1="32" x2="58" y2="32" stroke="rgba(255,227,39,0.58)" strokeWidth="1.2" />
        <circle cx="32" cy="32" r="2.2" fill="#ffe327" />
      </svg>

      {/* Top Map Header + Ruler Line */}
      <div className="hud-map-header">
        <div className="hud-map-title-group">
          <div className="hud-map-kicker">{"// HUB > MAP"}</div>
          <div className="hud-map-heading">MAP</div>
          <span className="hud-map-underline" />
        </div>
        <div className="hud-map-ruler-bar" aria-hidden="true" />
        <div className="hud-map-readout" aria-live="polite">
          <div ref={regionTextRef} className="hud-map-pin-badge">
            {readout.region}
          </div>
          <div ref={coordsTextRef} className="hud-map-kicker">
            {readout.coords}
          </div>
        </div>
      </div>

      {/* Centered Compact Dark Zoom Pill right under header ruler */}
      <span ref={zoomTextRef} className="hud-map-zoom-center-pill" aria-live="polite">
        {readout.zoom}
      </span>

      {/* Left Rim Zoom Stack (+ / - / Reset) */}
      <div className="hud-map-zoom" role="group" aria-label="Map zoom controls">
        <button type="button" aria-label="Zoom in world map" onClick={() => zoomStep(1.45)}>
          +
        </button>
        <button type="button" aria-label="Zoom out world map" onClick={() => zoomStep(1 / 1.45)}>
          −
        </button>
        <button
          type="button"
          aria-label="Reset world map zoom"
          onClick={() => {
            setPresetIdx(0);
            animateTo(DEFAULT_WORLD_CAMERA, true);
          }}
        >
          ◎
        </button>
      </div>

      {/* Right Rim Sector Cycle Button */}
      <button
        type="button"
        className="hud-map-sector-btn"
        aria-label={`Jump to next global sector (${SECTOR_PRESETS[(presetIdx + 1) % SECTOR_PRESETS.length].label})`}
        title={`Switch sector: ${SECTOR_PRESETS[(presetIdx + 1) % SECTOR_PRESETS.length].label}`}
        onClick={cyclePreset}
      >
        <span className="hud-map-sector-dot" aria-hidden="true" />
      </button>
    </div>
  );
}
