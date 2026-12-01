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
  /** Zoom multiplier (1.0 .. 12.0) */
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

export const WORLD_WIDTH = 1024;
export const WORLD_HEIGHT = 512;
export const MIN_ZOOM = 1.05;
export const MAX_ZOOM = 10.0;

/** Default East/Southeast Asia view framing APAC & lab nodes cleanly inside the circular lens */
export const DEFAULT_WORLD_CAMERA: WorldMapCamera = {
  centerX: 0.792,
  centerY: 0.312,
  zoom: 2.75
};

/** Synthetic AEGIS lab beacon pins (demo_only — illustrative geographic markers) */
export const SYNTHETIC_MAP_PINS: WorldMapPin[] = [
  { id: "lab-01", label: "AEGIS-APAC-01", x: 0.816, y: 0.352, style: "player" },
  { id: "win-01", label: "WIN-01", x: 0.788, y: 0.326, style: "green" },
  { id: "lnx-01", label: "LNX-01", x: 0.822, y: 0.282, style: "green" },
  { id: "det-01", label: "DET-01", x: 0.834, y: 0.338, style: "alert" },
  { id: "idn-01", label: "IDN-SOC", x: 0.797, y: 0.534, style: "yellow" },
  { id: "usa-01", label: "US-LAB", x: 0.232, y: 0.285, style: "green" },
  { id: "eu-01", label: "EU-LAB", x: 0.528, y: 0.218, style: "green" }
];

export function wrapUnitX(x: number): number {
  const m = x % 1;
  return m < 0 ? m + 1 : m;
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
  // Shortest wrapped delta in [-0.5, 0.5]
  let dx = wrapUnitX(normX) - cam.centerX;
  if (dx > 0.5) dx -= 1;
  if (dx < -0.5) dx += 1;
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

/**
 * Even-odd point-in-country hit test (matches WorldMapRasterPainter.swift center focus logic).
 */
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

function buildComponentPath(
  comp: WorldMapComponent,
  factor: number,
  tx: number,
  ty: number
): Path2D {
  const path = new Path2D();
  for (const ring of comp.r) {
    if (ring.length < 6) continue;
    path.moveTo(ring[0] * factor + tx, ring[1] * factor + ty);
    for (let i = 2; i < ring.length; i += 2) {
      path.lineTo(ring[i] * factor + tx, ring[i + 1] * factor + ty);
    }
    path.closePath();
  }
  return path;
}

/**
 * Renders the EndfieldHUD-style 3D-extruded tactical world map directly to a 2D Canvas.
 * Ported from EndfieldHUD WorldMapRasterPainter.swift:
 * - 4-pass 3D extruded bevel + cast drop shadow per country
 * - Glowing signal-yellow relief for the country under the center crosshair
 * - 45-degree diagonal tactical scanline hatching clipped strictly to landmass
 * - NOAA ETOPO 2022 bathymetric/elevation contours + sparse graticule
 * - Synthetic AEGIS lab beacon pins + optical vertical light beam
 */
export function renderWorldMapCanvas(
  ctx: CanvasRenderingContext2D,
  size: number,
  cam: WorldMapCamera,
  countriesData: WorldMapCountriesData | null,
  terrainData: WorldMapTerrainData | null,
  focusedId: string | null,
  pins: WorldMapPin[],
  dark: boolean
): void {
  const scale = size / 440;
  const factor = (size * cam.zoom) / WORLD_WIDTH;
  const originX = size * 0.5 - cam.centerX * size * cam.zoom;
  const originY = size * 0.5 - cam.centerY * (size * 0.5) * cam.zoom;
  const worldMinX = -originX / factor;
  const worldMinY = -originY / factor;
  const worldMaxX = (size - originX) / factor;
  const worldMaxY = (size - originY) / factor;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. Ocean backdrop (EndfieldHUD dark charcoal #1f1f1f / light slate)
  ctx.fillStyle = dark ? "#1d1f20" : "#cdd1cc";
  ctx.fillRect(0, 0, size, size);

  // Subtle radial ocean depth vignette
  const oceanGrad = ctx.createRadialGradient(size * 0.5, size * 0.46, size * 0.06, size * 0.5, size * 0.5, size * 0.55);
  oceanGrad.addColorStop(0, dark ? "rgba(56, 62, 62, 0.24)" : "rgba(255, 255, 255, 0.16)");
  oceanGrad.addColorStop(1, dark ? "rgba(10, 12, 13, 0.52)" : "rgba(40, 44, 42, 0.18)");
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Collect visible country Path2Ds across [-1, 0, +1] horizontal world wraps
  const normalPaths: Path2D[] = [];
  const focusedPaths: Path2D[] = [];
  const allLand = new Path2D();
  const padWorld = 16 / factor;

  if (countriesData) {
    for (let wrap = -1; wrap <= 1; wrap++) {
      const shift = wrap * WORLD_WIDTH;
      const vMinX = worldMinX - shift - padWorld;
      const vMaxX = worldMaxX - shift + padWorld;
      const vMinY = worldMinY - padWorld;
      const vMaxY = worldMaxY + padWorld;
      if (vMaxX < 0 || vMinX > WORLD_WIDTH || vMaxY < 0 || vMinY > WORLD_HEIGHT) continue;

      const tx = originX + shift * factor;
      const ty = originY;

      for (const country of countriesData.countries) {
        const [minX, minY, maxX, maxY] = country.b;
        if (maxX < vMinX || minX > vMaxX || maxY < vMinY || minY > vMaxY) continue;
        const isFocused = country.id === focusedId;

        for (const comp of country.c) {
          const [cMinX, cMinY, cMaxX, cMaxY] = comp.b;
          if (cMaxX < vMinX || cMinX > vMaxX || cMaxY < vMinY || cMinY > vMaxY) continue;
          if (Math.max(cMaxX - cMinX, cMaxY - cMinY) * factor < 0.7) continue;

          const p2d = buildComponentPath(comp, factor, tx, ty);
          allLand.addPath(p2d);
          if (isFocused) {
            focusedPaths.push(p2d);
          } else {
            normalPaths.push(p2d);
          }
        }
      }
    }
  }

  // 3. Draw country faces: non-focused first, then focused country in glowing 3D-extruded gold
  const drawGroup = (paths: Path2D[], highlighted: boolean) => {
    if (paths.length === 0) return;
    const compound = new Path2D();
    for (const p of paths) compound.addPath(p);

    // Cast shadow
    ctx.save();
    ctx.translate(3 * scale, 9 * scale);
    ctx.fillStyle = dark ? (highlighted ? "rgba(0,0,0,0.52)" : "rgba(0,0,0,0.42)") : "rgba(0,0,0,0.24)";
    ctx.fill(compound, "evenodd");
    ctx.restore();

    // 4-pass 3D depth extrusion (exact WorldMapRasterPainter.swift geometry)
    for (let idx = 0; idx < 4; idx++) {
      const depth = (4 - idx) * 1.55 * scale;
      const amount = idx / 3;
      ctx.save();
      ctx.translate(depth * 0.35, depth);
      if (highlighted) {
        const shade = 0.52 + amount * 0.14;
        ctx.fillStyle = `rgba(${Math.round(250 * shade)}, ${Math.round(224 * shade)}, ${Math.round(35 * shade)}, 0.96)`;
      } else {
        const g = Math.round(((dark ? 0.19 : 0.36) + amount * 0.12) * 255);
        ctx.fillStyle = `rgba(${g}, ${g + 1}, ${g}, 0.98)`;
      }
      ctx.fill(compound, "evenodd");
      ctx.restore();
    }

    // Top face fill
    if (highlighted) {
      const topGrad = ctx.createLinearGradient(0, size * 0.18, size, size * 0.82);
      topGrad.addColorStop(0, "rgba(244, 246, 86, 0.92)");
      topGrad.addColorStop(0.55, "rgba(222, 226, 48, 0.88)");
      topGrad.addColorStop(1, "rgba(182, 188, 32, 0.90)");
      ctx.fillStyle = topGrad;
    } else {
      ctx.fillStyle = dark ? "rgba(116, 120, 118, 0.52)" : "rgba(138, 142, 138, 0.44)";
    }
    ctx.fill(compound, "evenodd");

    // Crisp rim outline
    ctx.strokeStyle = highlighted
      ? "rgba(255, 253, 184, 0.96)"
      : dark
        ? "rgba(232, 235, 230, 0.72)"
        : "rgba(250, 250, 246, 0.82)";
    ctx.lineWidth = (highlighted ? 1.5 : 0.95) * scale;
    ctx.stroke(compound);
  };

  drawGroup(normalPaths, false);
  drawGroup(focusedPaths, true);

  // 4. Diagonal 45-degree tactical scanline hatching clipped strictly to landmass
  if (normalPaths.length > 0 || focusedPaths.length > 0) {
    ctx.save();
    ctx.clip(allLand, "evenodd");
    const step = 4.6 * scale;
    const rawPhase = ((cam.centerX * size * cam.zoom - cam.centerY * (size * 0.5) * cam.zoom) % step + step) % step;
    ctx.beginPath();
    for (let x = -size - step; x <= size * 2 + step; x += step) {
      ctx.moveTo(x - rawPhase, 0);
      ctx.lineTo(x - rawPhase + size, size);
    }
    ctx.strokeStyle = dark ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.15 * scale;
    ctx.stroke();
    ctx.restore();
  }

  // 5. Sparse lat/lon graticule (12 x 6)
  ctx.beginPath();
  for (let wrap = -1; wrap <= 1; wrap++) {
    const shift = wrap * WORLD_WIDTH;
    const tx = originX + shift * factor;
    if (tx + WORLD_WIDTH * factor < 0 || tx > size) continue;
    for (let i = 0; i <= 12; i++) {
      const gx = tx + (i * WORLD_WIDTH * factor) / 12;
      if (gx < 0 || gx > size) continue;
      ctx.moveTo(gx, Math.max(0, originY));
      ctx.lineTo(gx, Math.min(size, originY + WORLD_HEIGHT * factor));
    }
    for (let j = 0; j <= 6; j++) {
      const gy = originY + (j * WORLD_HEIGHT * factor) / 6;
      if (gy < 0 || gy > size) continue;
      ctx.moveTo(Math.max(0, tx), gy);
      ctx.lineTo(Math.min(size, tx + WORLD_WIDTH * factor), gy);
    }
  }
  ctx.strokeStyle = dark ? "rgba(210, 214, 210, 0.1)" : "rgba(48, 52, 50, 0.12)";
  ctx.lineWidth = 0.55 * scale;
  ctx.stroke();

  // 6. NOAA ETOPO 2022 bathymetric & elevation relief contours
  if (terrainData) {
    ctx.beginPath();
    for (let wrap = -1; wrap <= 1; wrap++) {
      const shift = wrap * WORLD_WIDTH;
      const vMinX = worldMinX - shift;
      const vMaxX = worldMaxX - shift;
      if (vMaxX < 0 || vMinX > WORLD_WIDTH) continue;
      const tx = originX + shift * factor;
      for (const band of terrainData.bands) {
        for (const line of band.l) {
          const pts = line.p;
          if (pts.length < 4) continue;
          ctx.moveTo(pts[0] * factor + tx, pts[1] * factor + originY);
          for (let i = 2; i < pts.length; i += 2) {
            ctx.lineTo(pts[i] * factor + tx, pts[i + 1] * factor + originY);
          }
          if (line.cl === 1) ctx.closePath();
        }
      }
    }
    ctx.strokeStyle = dark ? "rgba(184, 200, 204, 0.24)" : "rgba(46, 58, 64, 0.24)";
    ctx.lineWidth = 0.45 * scale;
    ctx.stroke();
  }

  // 7. Tactical link arcs between synthetic pins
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

  // 8. Draw pins + signature vertical optical light beam on player marker
  for (const { pin, sx, sy } of screenPins) {
    if (sx < -40 || sx > size + 40 || sy < -40 || sy > size + 40) continue;
    if (pin.style === "player") {
      // Vertical golden light beam (EndfieldHUD WorldMapPinArtwork)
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

      // Subtle radar halo
      ctx.strokeStyle = "rgba(255, 253, 180, 0.58)";
      ctx.lineWidth = 1.1 * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, 14 * scale, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp white directional pointer arrow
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
      // Dark circular radar hub pin with lightning bolt (reference lower marker)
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
