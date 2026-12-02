export interface WorldMapComponent {
  /** Bounding box [minX, minY, maxX, maxY] in 1024x512 world units */
  b: [number, number, number, number];
  /** Flat coordinate rings [x0, y0, x1, y1, ...] */
  r: number[][];
}

export interface WorldMapCountry {
  id: string;
  name: string;
  b: [number, number, number, number];
  c: WorldMapComponent[];
}

export interface WorldMapCountriesData {
  world: [number, number];
  attribution: string;
  countries: WorldMapCountry[];
}

export interface WorldMapTerrainLine {
  cl: number;
  p: number[];
}

export interface WorldMapTerrainBand {
  e: number;
  l: WorldMapTerrainLine[];
}

export interface WorldMapTerrainData {
  world: [number, number];
  attribution: string;
  bands: WorldMapTerrainBand[];
}

export interface WorldMapCamera {
  /** Normalized world X in [0, 1) where 0 = -180 lon, 0.5 = 0 lon, 1 = +180 lon */
  centerX: number;
  /** Normalized world Y in [0, 1] where 0 = +90 lat, 0.5 = 0 lat, 1 = -90 lat */
  centerY: number;
  /** Zoom multiplier (1.05 .. 10.0) */
  zoom: number;
}

export interface WorldMapPin {
  id: string;
  label: string;
  /** Normalized [0..1) world X */
  x: number;
  /** Normalized [0..1] world Y */
  y: number;
  style: "player" | "green" | "yellow" | "alert";
}

export interface CompiledCountryEntry {
  country: WorldMapCountry;
  /** Pre-compiled world-space (1024x512) Path2D containing all components & rings */
  path: Path2D;
}

export interface CompiledWorldMapCache {
  countries: CompiledCountryEntry[];
  /** Combined landmass Path2D in world space (1024x512) for instant single-call clipping */
  allLand: Path2D;
  /** Combined terrain contours Path2D in world space (1024x512) */
  terrain: Path2D | null;
}

export const WORLD_WIDTH = 1024;
export const WORLD_HEIGHT = 512;
export const MIN_ZOOM = 1.05;
export const MAX_ZOOM = 10.0;

/** Default East/Southeast Asia view matching EndfieldHUD reference framing (CHN highlighted in 3D gold) */
export const DEFAULT_WORLD_CAMERA: WorldMapCamera = {
  centerX: 0.793,
  centerY: 0.304,
  zoom: 3.1
};

/** Synthetic AEGIS lab beacon pins (demo_only — illustrative geographic markers) */
export const SYNTHETIC_MAP_PINS: WorldMapPin[] = [
  { id: "lab-01", label: "AEGIS-APAC-01", x: 0.816, y: 0.356, style: "player" },
  { id: "win-01", label: "WIN-01", x: 0.788, y: 0.318, style: "green" },
  { id: "lnx-01", label: "LNX-01", x: 0.822, y: 0.278, style: "green" },
  { id: "det-01", label: "DET-01", x: 0.831, y: 0.332, style: "green" },
  { id: "sea-01", label: "SEA-HUB", x: 0.792, y: 0.418, style: "yellow" },
  { id: "usa-01", label: "US-LAB", x: 0.232, y: 0.285, style: "green" },
  { id: "eu-01", label: "EU-LAB", x: 0.528, y: 0.218, style: "green" }
];

export function wrapUnitX(x: number): number {
  const m = x % 1;
  return m < 0 ? m + 1 : m;
}

/** Shortest signed horizontal delta from a -> b in [-0.5, 0.5] */
export function shortestDeltaX(fromX: number, toX: number): number {
  let d = wrapUnitX(toX) - wrapUnitX(fromX);
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}

export function clampCamera(cam: WorldMapCamera): WorldMapCamera {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number.isFinite(cam.zoom) ? cam.zoom : DEFAULT_WORLD_CAMERA.zoom));
  const halfSpanY = 0.5 / zoom;
  const minY = Math.min(0.45, Math.max(0.06, halfSpanY * 0.65));
  const maxY = 1 - minY;
  return {
    centerX: wrapUnitX(Number.isFinite(cam.centerX) ? cam.centerX : DEFAULT_WORLD_CAMERA.centerX),
    centerY: Math.min(maxY, Math.max(minY, Number.isFinite(cam.centerY) ? cam.centerY : DEFAULT_WORLD_CAMERA.centerY)),
    zoom
  };
}

export function formatCoordinates(centerX: number, centerY: number): string {
  const lon = wrapUnitX(centerX) * 360 - 180;
  const lat = 90 - centerY * 180;
  const latDir = lat >= 0 ? "N" : "S";
  const lonDir = lon >= 0 ? "E" : "W";
  return `${latDir} ${Math.abs(lat).toFixed(1)}° · ${lonDir} ${Math.abs(lon).toFixed(1)}°`;
}

/**
 * Exact circular disc hit-test matching EndfieldHUD WorldMapCanvas.onMap(point).
 * Prevents square-corner wheel/pointer events outside the visible circular bezel from zooming the map.
 */
export function isPointInsideMapCircle(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRectReadOnly, "left" | "top" | "width" | "height">
): boolean {
  if (rect.width <= 0 || rect.height <= 0) return false;
  const rx = rect.width * 0.5;
  const ry = rect.height * 0.5;
  const nx = (clientX - (rect.left + rx)) / rx;
  const ny = (clientY - (rect.top + ry)) / ry;
  return nx * nx + ny * ny <= 1;
}

export function screenToWorld(
  px: number,
  py: number,
  size: number,
  cam: WorldMapCamera
): { wx: number; wy: number; normX: number; normY: number } {
  const factor = (size * cam.zoom) / WORLD_WIDTH;
  const originX = size * 0.5 - cam.centerX * size * cam.zoom;
  const originY = size * 0.5 - cam.centerY * (size * 0.5) * cam.zoom;
  const rawWx = (px - originX) / factor;
  const rawWy = (py - originY) / factor;
  const normX = wrapUnitX(rawWx / WORLD_WIDTH);
  const normY = Math.min(1, Math.max(0, rawWy / WORLD_HEIGHT));
  return { wx: normX * WORLD_WIDTH, wy: normY * WORLD_HEIGHT, normX, normY };
}

export function worldToScreen(
  normX: number,
  normY: number,
  size: number,
  cam: WorldMapCamera
): { sx: number; sy: number } {
  const dx = shortestDeltaX(cam.centerX, normX);
  const sx = size * 0.5 + dx * size * cam.zoom;
  const sy = size * 0.5 + (normY - cam.centerY) * (size * 0.5) * cam.zoom;
  return { sx, sy };
}

function pointInRing(x: number, y: number, ring: number[]): boolean {
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = ring[i];
    const yi = ring[i + 1];
    const xj = ring[j];
    const yj = ring[j + 1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function findCountryAt(
  wx: number,
  wy: number,
  countries: WorldMapCountry[]
): WorldMapCountry | null {
  for (const country of countries) {
    const [minX, minY, maxX, maxY] = country.b;
    if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
    for (const comp of country.c) {
      const [cMinX, cMinY, cMaxX, cMaxY] = comp.b;
      if (wx < cMinX || wx > cMaxX || wy < cMinY || wy > cMaxY) continue;
      let inside = false;
      for (const ring of comp.r) {
        if (pointInRing(wx, wy, ring)) inside = !inside;
      }
      if (inside) return country;
    }
  }
  return null;
}

/**
 * Compiles all 229 countries and NOAA ETOPO 2022 relief contours into world-space Path2Ds ONCE.
 * Eliminates all per-frame Path2D allocations and vertex loops during rendering.
 */
export function compileWorldMapCache(
  countriesData: WorldMapCountriesData | null,
  terrainData: WorldMapTerrainData | null
): CompiledWorldMapCache | null {
  if (typeof Path2D === "undefined") return null;

  const countries: CompiledCountryEntry[] = [];
  const allLand = new Path2D();

  if (countriesData) {
    for (const country of countriesData.countries) {
      const path = new Path2D();
      for (const comp of country.c) {
        for (const ring of comp.r) {
          if (ring.length < 6) continue;
          path.moveTo(ring[0], ring[1]);
          for (let i = 2; i < ring.length; i += 2) {
            path.lineTo(ring[i], ring[i + 1]);
          }
          path.closePath();
        }
      }
      allLand.addPath(path);
      countries.push({ country, path });
    }
  }

  let terrain: Path2D | null = null;
  if (terrainData) {
    terrain = new Path2D();
    for (const band of terrainData.bands) {
      for (const line of band.l) {
        const pts = line.p;
        if (pts.length < 4) continue;
        terrain.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) {
          terrain.lineTo(pts[i], pts[i + 1]);
        }
        if (line.cl === 1) terrain.closePath();
      }
    }
  }

  return { countries, allLand, terrain };
}

/**
 * Renders the full 3D-extruded world map (ocean, 4-pass bevel countries, focused gold relief,
 * 45-degree diagonal hatching, graticule, and ETOPO 2022 contours) into a padded offscreen raster.
 * Matches EndfieldHUD WorldMapRasterPainter.swift padded tile strategy for locked 60/120fps panning.
 */
export function renderWorldMapTerrainRaster(
  ctx: CanvasRenderingContext2D,
  viewportSize: number,
  pad: number,
  cam: WorldMapCamera,
  cache: CompiledWorldMapCache | null,
  focusedId: string | null,
  dark: boolean
): void {
  const totalSize = viewportSize + pad * 2;
  const scale = viewportSize / 440;
  const factor = (viewportSize * cam.zoom) / WORLD_WIDTH;
  const originX = pad + viewportSize * 0.5 - cam.centerX * viewportSize * cam.zoom;
  const originY = pad + viewportSize * 0.5 - cam.centerY * (viewportSize * 0.5) * cam.zoom;
  const worldMinX = -originX / factor;
  const worldMaxX = (totalSize - originX) / factor;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. Ocean fill
  ctx.fillStyle = dark ? "#1d1f20" : "#cdd1cc";
  ctx.fillRect(0, 0, totalSize, totalSize);

  const padWorld = 20 / factor;

  if (cache) {
    // 2. Render non-focused landmass in world space with single-pass GPU transforms (0 Path2D allocations!)
    const drawWorldPass = (
      shiftX: number,
      dxPx: number,
      dyPx: number,
      fillStyle: string | CanvasGradient,
      strokeStyle?: string,
      strokeWidthPx?: number,
      onlyFocused?: boolean
    ) => {
      const tx = originX + shiftX * factor + dxPx;
      const ty = originY + dyPx;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(factor, factor);
      ctx.fillStyle = fillStyle;

      if (onlyFocused === false) {
        ctx.fill(cache.allLand, "evenodd");
        if (strokeStyle && strokeWidthPx) {
          ctx.strokeStyle = strokeStyle;
          ctx.lineWidth = strokeWidthPx / factor;
          ctx.stroke(cache.allLand);
        }
      } else if (onlyFocused === true && focusedId) {
        const entry = cache.countries.find((e) => e.country.id === focusedId);
        if (entry) {
          ctx.fill(entry.path, "evenodd");
          if (strokeStyle && strokeWidthPx) {
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = strokeWidthPx / factor;
            ctx.stroke(entry.path);
          }
        }
      }
      ctx.restore();
    };

    const visibleWraps: number[] = [];
    for (let wrap = -1; wrap <= 1; wrap++) {
      const shift = wrap * WORLD_WIDTH;
      if (worldMaxX - shift + padWorld >= 0 && worldMinX - shift - padWorld <= WORLD_WIDTH) {
        visibleWraps.push(shift);
      }
    }

    // 2A. All base landmasses (cast shadow + 4-pass 3D bevel + top face + crisp border)
    for (const shift of visibleWraps) {
      // Drop shadow
      drawWorldPass(shift, 3 * scale, 9 * scale, dark ? "rgba(0,0,0,0.42)" : "rgba(0,0,0,0.22)", undefined, undefined, false);
      // 4 stacked 3D depth passes
      for (let idx = 0; idx < 4; idx++) {
        const depth = (4 - idx) * 1.55 * scale;
        const amount = idx / 3;
        const g = Math.round(((dark ? 0.19 : 0.36) + amount * 0.12) * 255);
        drawWorldPass(shift, depth * 0.35, depth, `rgba(${g}, ${g + 1}, ${g}, 0.98)`, undefined, undefined, false);
      }
      // Top fill + outline
      drawWorldPass(
        shift,
        0,
        0,
        dark ? "rgba(116, 120, 118, 0.56)" : "rgba(138, 142, 138, 0.46)",
        dark ? "rgba(232, 235, 230, 0.72)" : "rgba(250, 250, 246, 0.82)",
        0.95 * scale,
        false
      );
    }

    // 2B. Focused country on top in luminous matte Endfield yellow-chartreuse (exact reference look!)
    if (focusedId) {
      const topGrad = ctx.createLinearGradient(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      topGrad.addColorStop(0, "rgba(232, 236, 84, 0.96)");
      topGrad.addColorStop(0.55, "rgba(216, 222, 66, 0.95)");
      topGrad.addColorStop(1, "rgba(186, 194, 48, 0.96)");

      for (const shift of visibleWraps) {
        drawWorldPass(shift, 3 * scale, 10 * scale, "rgba(0,0,0,0.58)", undefined, undefined, true);
        for (let idx = 0; idx < 4; idx++) {
          const depth = (4 - idx) * 1.75 * scale;
          const amount = idx / 3;
          const shade = 0.46 + amount * 0.16;
          drawWorldPass(
            shift,
            depth * 0.32,
            depth,
            `rgba(${Math.round(224 * shade)}, ${Math.round(218 * shade)}, ${Math.round(54 * shade)}, 0.98)`,
            undefined,
            undefined,
            true
          );
        }
        drawWorldPass(shift, 0, 0, topGrad, "rgba(255, 254, 196, 0.96)", 1.65 * scale, true);
      }
    }

    // 3. Diagonal 45-degree tactical scanline hatching clipped strictly to landmass
    const landClip = new Path2D();
    for (const shift of visibleWraps) {
      const m = new DOMMatrix().translate(originX + shift * factor, originY).scale(factor, factor);
      landClip.addPath(cache.allLand, m);
    }
    ctx.save();
    ctx.clip(landClip, "evenodd");
    const step = 4.6 * scale;
    const rawPhase = ((cam.centerX * viewportSize * cam.zoom - cam.centerY * (viewportSize * 0.5) * cam.zoom) % step + step) % step;
    ctx.beginPath();
    for (let x = -totalSize - step; x <= totalSize * 2 + step; x += step) {
      ctx.moveTo(x - rawPhase, 0);
      ctx.lineTo(x - rawPhase + totalSize, totalSize);
    }
    ctx.strokeStyle = dark ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.15 * scale;
    ctx.stroke();
    ctx.restore();

    // 4. NOAA ETOPO 2022 relief contours (single cached Path2D per wrap!)
    if (cache.terrain) {
      ctx.strokeStyle = dark ? "rgba(184, 200, 204, 0.24)" : "rgba(46, 58, 64, 0.24)";
      for (const shift of visibleWraps) {
        ctx.save();
        ctx.translate(originX + shift * factor, originY);
        ctx.scale(factor, factor);
        ctx.lineWidth = (0.45 * scale) / factor;
        ctx.stroke(cache.terrain);
        ctx.restore();
      }
    }
  }

  // 5. Sparse lat/lon graticule (12 x 6)
  ctx.beginPath();
  for (let wrap = -1; wrap <= 1; wrap++) {
    const shift = wrap * WORLD_WIDTH;
    const tx = originX + shift * factor;
    if (tx + WORLD_WIDTH * factor < 0 || tx > totalSize) continue;
    for (let i = 0; i <= 12; i++) {
      const gx = tx + (i * WORLD_WIDTH * factor) / 12;
      if (gx < 0 || gx > totalSize) continue;
      ctx.moveTo(gx, Math.max(0, originY));
      ctx.lineTo(gx, Math.min(totalSize, originY + WORLD_HEIGHT * factor));
    }
    for (let j = 0; j <= 6; j++) {
      const gy = originY + (j * WORLD_HEIGHT * factor) / 6;
      if (gy < 0 || gy > totalSize) continue;
      ctx.moveTo(Math.max(0, tx), gy);
      ctx.lineTo(Math.min(totalSize, tx + WORLD_WIDTH * factor), gy);
    }
  }
  ctx.strokeStyle = dark ? "rgba(210, 214, 210, 0.1)" : "rgba(48, 52, 50, 0.12)";
  ctx.lineWidth = 0.55 * scale;
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws lightweight foreground telemetry overlay (links, pins, player optical beam, ocean vignette)
 * at full 60/120fps directly onto the display canvas after blitting the padded terrain raster.
 */
export function renderWorldMapPinsOverlay(
  ctx: CanvasRenderingContext2D,
  size: number,
  cam: WorldMapCamera,
  pins: WorldMapPin[],
  dark: boolean
): void {
  const scale = size / 440;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Subtle radial vignette
  const oceanGrad = ctx.createRadialGradient(size * 0.5, size * 0.46, size * 0.08, size * 0.5, size * 0.5, size * 0.54);
  oceanGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
  oceanGrad.addColorStop(1, dark ? "rgba(8, 10, 11, 0.44)" : "rgba(30, 34, 32, 0.16)");
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, size, size);

  const screenPins = pins.map((pin) => ({ pin, ...worldToScreen(pin.x, pin.y, size, cam) }));
  const playerPin = screenPins.find((p) => p.pin.style === "player");

  if (playerPin) {
    ctx.save();
    ctx.setLineDash([4 * scale, 4 * scale]);
    ctx.strokeStyle = "rgba(255, 227, 39, 0.52)";
    ctx.lineWidth = 1.15 * scale;
    for (const sp of screenPins) {
      if (sp === playerPin) continue;
      const dist = Math.hypot(sp.sx - playerPin.sx, sp.sy - playerPin.sy);
      if (dist > size * 0.95) continue;
      ctx.beginPath();
      ctx.moveTo(playerPin.sx, playerPin.sy);
      ctx.quadraticCurveTo(
        (playerPin.sx + sp.sx) * 0.5,
        Math.min(playerPin.sy, sp.sy) - dist * 0.14,
        sp.sx,
        sp.sy
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const { pin, sx, sy } of screenPins) {
    if (sx < -40 || sx > size + 40 || sy < -40 || sy > size + 40) continue;
    if (pin.style === "player") {
      const beamH = 112 * scale;
      const beamW = 14 * scale;
      const grad = ctx.createLinearGradient(sx, sy - beamH, sx, sy);
      grad.addColorStop(0, "rgba(255, 245, 80, 0)");
      grad.addColorStop(0.62, "rgba(255, 242, 72, 0.45)");
      grad.addColorStop(1, "rgba(255, 255, 240, 0.95)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx - beamW * 0.72, sy - beamH);
      ctx.lineTo(sx + beamW * 0.72, sy - beamH);
      ctx.lineTo(sx + beamW * 0.34, sy);
      ctx.lineTo(sx - beamW * 0.34, sy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 253, 180, 0.58)";
      ctx.lineWidth = 1.1 * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, 14 * scale, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#171a16";
      ctx.lineWidth = 1.5 * scale;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 9.5 * scale);
      ctx.lineTo(sx + 7.5 * scale, sy + 7.5 * scale);
      ctx.lineTo(sx, sy + 3.6 * scale);
      ctx.lineTo(sx - 7.5 * scale, sy + 7.5 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pin.style === "yellow") {
      ctx.fillStyle = "#16181a";
      ctx.strokeStyle = "rgba(244, 243, 237, 0.65)";
      ctx.lineWidth = 1.4 * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, 10.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffe327";
      ctx.beginPath();
      ctx.moveTo(sx + 1.2 * scale, sy - 5.2 * scale);
      ctx.lineTo(sx - 3.6 * scale, sy + 0.8 * scale);
      ctx.lineTo(sx - 0.3 * scale, sy + 0.8 * scale);
      ctx.lineTo(sx - 1.4 * scale, sy + 5.2 * scale);
      ctx.lineTo(sx + 3.8 * scale, sy - 0.8 * scale);
      ctx.lineTo(sx + 0.4 * scale, sy - 0.8 * scale);
      ctx.closePath();
      ctx.fill();
    } else {
      const color = pin.style === "alert" ? "#ff5c5c" : "#a8f233";
      ctx.strokeStyle = pin.style === "alert" ? "rgba(255, 92, 92, 0.72)" : "rgba(26, 29, 23, 0.62)";
      ctx.lineWidth = 1.2 * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, 8.2 * scale, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.strokeStyle = "#171a16";
      ctx.lineWidth = 1.5 * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.8 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}
