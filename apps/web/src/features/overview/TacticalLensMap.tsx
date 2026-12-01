"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "@/components/security/ThemeProvider";
import {
  clampCamera,
  DEFAULT_WORLD_CAMERA,
  findCountryAt,
  formatCoordinates,
  renderWorldMapCanvas,
  screenToWorld,
  SYNTHETIC_MAP_PINS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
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

// Module-level cache so returning to /overview never refetches JSON
let cachedCountries: WorldMapCountriesData | null = null;
let cachedTerrain: WorldMapTerrainData | null = null;

/**
 * Interactive EndfieldHUD-style Tactical World Map powered by Natural Earth 1:10m country polygons
 * and NOAA ETOPO 2022 bathymetric/elevation relief contours.
 * Supports smooth pointer drag panning, mouse-wheel zooming, click-to-focus any country in 3D gold,
 * +/-/reset zoom pillar, and sector quick-cycling.
 */
export function TacticalLensMap() {
  const { theme } = useTheme();
  const dark = theme !== "light";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [camera, setCamera] = useState<WorldMapCamera>(DEFAULT_WORLD_CAMERA);
  const [countries, setCountries] = useState<WorldMapCountriesData | null>(() => cachedCountries);
  const [terrain, setTerrain] = useState<WorldMapTerrainData | null>(() => cachedTerrain);
  const [presetIdx, setPresetIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startCam: WorldMapCamera;
    moved: boolean;
  } | null>(null);

  // Load compact public-domain geographic assets once on client
  useEffect(() => {
    let active = true;
    if (!cachedCountries && typeof fetch === "function") {
      fetch("/data/worldmap-countries.json")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: WorldMapCountriesData | null) => {
          if (!active || !data) return;
          cachedCountries = data;
          setCountries(data);
        })
        .catch(() => {
          // Graceful fallback if offline or in test environment
        });
    }
    if (!cachedTerrain && typeof fetch === "function") {
      fetch("/data/worldmap-terrain.json")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: WorldMapTerrainData | null) => {
          if (!active || !data) return;
          cachedTerrain = data;
          setTerrain(data);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  const focusedCountry = useMemo(() => {
    if (!countries) return null;
    return findCountryAt(camera.centerX * WORLD_WIDTH, camera.centerY * WORLD_HEIGHT, countries.countries);
  }, [camera.centerX, camera.centerY, countries]);

  const coordsLabel = useMemo(
    () => formatCoordinates(camera.centerX, camera.centerY),
    [camera.centerX, camera.centerY]
  );

  // Render canvas whenever camera, data, theme, or container size changes
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;

    const rect = container.getBoundingClientRect();
    const cssSize = Math.max(240, Math.round(rect.width || 560));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetPx = Math.round(cssSize * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    renderWorldMapCanvas(
      ctx,
      cssSize,
      camera,
      countries,
      terrain,
      focusedCountry?.id ?? null,
      SYNTHETIC_MAP_PINS,
      dark
    );
    ctx.restore();
  }, [camera, countries, terrain, focusedCountry?.id, dark]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [draw]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => draw());
    observer.observe(container);
    return () => observer.disconnect();
  }, [draw]);

  const zoomBy = useCallback((factor: number, anchor?: { px: number; py: number; size: number }) => {
    setCamera((prev) => {
      const nextZoom = clampCamera({ ...prev, zoom: prev.zoom * factor }).zoom;
      if (!anchor || anchor.size <= 0) {
        return clampCamera({ ...prev, zoom: nextZoom });
      }
      const before = screenToWorld(anchor.px, anchor.py, anchor.size, prev);
      const scaleRatio = prev.zoom / nextZoom;
      const dx = (anchor.px - anchor.size * 0.5) / (anchor.size * prev.zoom);
      const dy = (anchor.py - anchor.size * 0.5) / (anchor.size * 0.5 * prev.zoom);
      return clampCamera({
        centerX: before.normX - dx * scaleRatio,
        centerY: before.normY - dy * scaleRatio,
        zoom: nextZoom
      });
    });
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCam: camera,
      moved: false
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const container = containerRef.current;
    if (!drag || !container) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const size = Math.max(240, container.getBoundingClientRect().width || 560);
    setCamera(
      clampCamera({
        centerX: drag.startCam.centerX - dx / (size * drag.startCam.zoom),
        centerY: drag.startCam.centerY - dy / (size * 0.5 * drag.startCam.zoom),
        zoom: drag.startCam.zoom
      })
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const container = containerRef.current;
    dragRef.current = null;
    setIsDragging(false);
    if (!drag || !container) return;

    // Click without drag: recenter smoothly on clicked country / coordinates
    if (!drag.moved) {
      const rect = container.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const world = screenToWorld(px, py, rect.width || 560, camera);
      setCamera((prev) => clampCamera({ ...prev, centerX: world.normX, centerY: world.normY }));
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const notches = Math.max(-4, Math.min(4, -e.deltaY / 100));
    if (notches === 0) return;
    zoomBy(Math.pow(1.16, notches), {
      px: e.clientX - rect.left,
      py: e.clientY - rect.top,
      size: rect.width || 560
    });
  };

  const cyclePreset = () => {
    const next = (presetIdx + 1) % SECTOR_PRESETS.length;
    setPresetIdx(next);
    setCamera(SECTOR_PRESETS[next].camera);
  };

  return (
    <div
      ref={containerRef}
      className="hud-terrain"
      role="img"
      aria-label="Synthetic lab topology tactical map"
    >
      {/* Interactive High-Resolution Geographic Canvas (Natural Earth + NOAA ETOPO 2022) */}
      <canvas
        ref={canvasRef}
        className="hud-worldmap-canvas"
        data-dragging={isDragging ? "true" : "false"}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
          setIsDragging(false);
        }}
        onWheel={handleWheel}
      />

      {/* Center Reticle Crosshair (matches WorldMapCanvas.swift crosshair) */}
      <svg className="hud-map-crosshair" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <line x1="32" y1="6" x2="32" y2="22" stroke="rgba(255,227,39,0.58)" strokeWidth="1.2" />
        <line x1="32" y1="42" x2="32" y2="58" stroke="rgba(255,227,39,0.58)" strokeWidth="1.2" />
        <line x1="6" y1="32" x2="22" y2="32" stroke="rgba(255,227,39,0.58)" strokeWidth="1.2" />
        <line x1="42" y1="32" x2="58" y2="32" stroke="rgba(255,227,39,0.58)" strokeWidth="1.2" />
        <circle cx="32" cy="32" r="2.2" fill="#ffe327" />
      </svg>

      {/* Top Map Header + Live Zoom Readout & Focused Region */}
      <div className="hud-map-header">
        <div>
          <div className="hud-map-kicker">AEGIS // WORLD MAP</div>
          <div className="hud-map-heading">MAP</div>
          <span className="hud-map-underline" />
        </div>
        <div className="hud-map-readout" aria-live="polite">
          <span className="hud-map-zoom-pill">{camera.zoom.toFixed(1)}×</span>
          <div className="hud-map-kicker" style={{ color: "var(--signal)" }}>
            {focusedCountry ? `${focusedCountry.id} · ${focusedCountry.name.toUpperCase()}` : "GLOBAL OCEAN"}
          </div>
          <div className="hud-map-kicker">{coordsLabel}</div>
        </div>
      </div>

      {/* Left Rim Zoom Stack (+ / - / Reset) */}
      <div className="hud-map-zoom" role="group" aria-label="Map zoom controls">
        <button type="button" aria-label="Zoom in world map" onClick={() => zoomBy(1.45)}>
          +
        </button>
        <button type="button" aria-label="Zoom out world map" onClick={() => zoomBy(1 / 1.45)}>
          −
        </button>
        <button
          type="button"
          aria-label="Reset world map zoom"
          onClick={() => {
            setPresetIdx(0);
            setCamera(DEFAULT_WORLD_CAMERA);
          }}
        >
          ◎
        </button>
      </div>

      {/* Right Rim Sector Cycle Button (matches WorldMapCanvas right-rim circular pin control) */}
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
