"use client";

import { useState } from "react";

const ZOOM_STEPS = [1, 1.32, 1.68] as const;

/**
 * Interactive EndfieldHUD-style Tactical World Map rendered inside the center circular lens:
 * dark charcoal ocean + graticule, multi-continent silhouettes, 3D-extruded glowing signal-yellow
 * monitored sector, vertical optical beacon beam, live lab nodes, and working +/-/reset zoom controls.
 */
export function TacticalLensMap() {
  const [zoomIdx, setZoomIdx] = useState<number>(0);
  const zoom = ZOOM_STEPS[zoomIdx];

  return (
    <div className="hud-terrain" role="img" aria-label="Synthetic lab topology tactical map">
      <div className="hud-map-header">
        <div>
          <div className="hud-map-kicker">AEGIS // WORLD MAP</div>
          <div className="hud-map-heading">MAP</div>
          <span className="hud-map-underline" />
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="hud-map-kicker">ZOOM {zoom.toFixed(2)}×</div>
          <div className="hud-map-kicker" style={{ color: "var(--signal)" }}>
            APAC · LAB-01
          </div>
        </div>
      </div>

      <svg
        className="hud-worldmap-svg"
        viewBox="0 0 900 900"
        fill="none"
        aria-hidden="true"
        style={{ transform: `scale(${zoom})` }}
      >
        <defs>
          <linearGradient id="wmGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#eff452" />
            <stop offset="52%" stopColor="#d9de32" />
            <stop offset="100%" stopColor="#a7ae1e" />
          </linearGradient>
          <linearGradient id="wmExtrude" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#656b16" />
            <stop offset="100%" stopColor="#25280a" />
          </linearGradient>
          <linearGradient id="wmBeam" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fff44f" stopOpacity="0" />
            <stop offset="68%" stopColor="#fff44f" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.95" />
          </linearGradient>
          <pattern id="wmDots" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="rgba(244,243,237,0.14)" />
          </pattern>
        </defs>

        {/* Fine world map dotted ocean grid + lat/lon graticule */}
        <rect x="0" y="0" width="900" height="900" fill="url(#wmDots)" opacity="0.65" />
        <g stroke="rgba(244, 243, 237, 0.08)" strokeWidth="1.2">
          <ellipse cx="450" cy="450" rx="390" ry="390" />
          <ellipse cx="450" cy="450" rx="285" ry="285" strokeDasharray="4 10" />
          <line x1="40" y1="290" x2="860" y2="290" />
          <line x1="40" y1="450" x2="860" y2="450" />
          <line x1="40" y1="610" x2="860" y2="610" />
          <line x1="270" y1="40" x2="270" y2="860" />
          <line x1="450" y1="40" x2="450" y2="860" />
          <line x1="630" y1="40" x2="630" y2="860" />
        </g>

        {/* Global Dark Continental Landmasses (Americas, Europe, Africa, Eurasia, Australia) */}
        <g fill="rgba(72, 77, 74, 0.78)" stroke="rgba(220, 224, 218, 0.34)" strokeWidth="1.6" strokeLinejoin="round">
          {/* North America (left edge) */}
          <path d="M24 220 L118 194 L184 236 L176 314 L126 368 L98 416 L46 392 L18 302 Z" />
          {/* South America (lower left) */}
          <path d="M126 462 L186 488 L208 564 L164 684 L122 668 L108 552 Z" />
          {/* Europe */}
          <path d="M262 214 L348 192 L410 218 L398 286 L332 308 L268 292 L248 250 Z" />
          {/* Africa */}
          <path d="M264 334 L362 326 L422 396 L396 544 L342 628 L294 556 L284 446 L246 392 Z" />
          {/* Northern Eurasia / Siberia */}
          <path d="M396 184 L558 164 L718 190 L792 256 L724 304 L596 296 L486 310 L404 278 Z" />
          {/* India & South Asia */}
          <path d="M432 384 L504 374 L538 456 L496 524 L452 468 Z" />
          {/* Southeast Asia Mainland */}
          <path d="M542 466 L608 468 L628 538 L586 588 L548 544 Z" />
          {/* Maritime Southeast Asia / Indonesia & Philippines */}
          <path d="M558 608 L636 626 L688 622 L726 640 L674 652 L592 644 Z" />
          <path d="M676 522 L706 534 L700 574 L674 562 Z" />
          {/* Japan & Korea */}
          <path d="M726 356 L754 366 L748 414 L722 402 Z" />
          <path d="M768 332 L796 358 L784 422 L758 414 L770 368 Z" />
          {/* Australia (lower right) */}
          <path d="M652 678 L758 666 L806 724 L768 784 L674 770 L640 722 Z" />
        </g>

        {/* 3D Extruded Dark-Olive Base of Highlighted Active Monitored Region (EndfieldHUD Relief Style) */}
        <path
          d="M424 348 L478 308 L556 302 L614 274 L674 242 L722 284 L714 348 L742 396 L718 456 L666 508 L596 524 L544 484 L486 476 L432 436 Z"
          transform="translate(0, 18)"
          fill="url(#wmExtrude)"
        />

        {/* Highlighted Glowing Signal-Yellow Active Region */}
        <path
          d="M424 348 L478 308 L556 302 L614 274 L674 242 L722 284 L714 348 L742 396 L718 456 L666 508 L596 524 L544 484 L486 476 L432 436 Z"
          fill="url(#wmGold)"
          stroke="#fbffaa"
          strokeWidth="2.4"
          strokeLinejoin="round"
          style={{ filter: "drop-shadow(0 12px 28px rgba(229, 232, 59, 0.34))" }}
        />

        {/* Subtle Global Threat Telemetry Arcs connecting Monitored Nodes */}
        <g stroke="#ffe327" strokeWidth="1.6" strokeDasharray="6 5" opacity="0.68">
          <path d="M138 294 Q346 196 566 404" />
          <path d="M332 258 Q464 252 624 446" />
          <path d="M624 446 Q674 544 636 626" />
        </g>

        {/* Vertical Optical Light Beam + Crisp White Directional Pointer (Exact Reference Detail!) */}
        <polygon points="602,162 630,162 638,448 614,448" fill="url(#wmBeam)" />
        <polygon points="626,422 646,458 626,448 608,460" fill="#ffffff" stroke="#1a1d17" strokeWidth="2.4" />

        {/* Monitored Lab Node Beacons inside Highlighted Sector */}
        <g>
          <circle cx="554" cy="402" r="16" stroke="#1a1d17" strokeWidth="1.8" strokeDasharray="3 3" opacity="0.65" />
          <circle cx="554" cy="402" r="7" fill="#46c978" stroke="#1a1d17" strokeWidth="2.2" />
          <circle cx="672" cy="368" r="14" stroke="#1a1d17" strokeWidth="1.6" strokeDasharray="3 3" opacity="0.6" />
          <circle cx="672" cy="368" r="6.5" fill="#46c978" stroke="#1a1d17" strokeWidth="2.2" />
          <circle cx="678" cy="436" r="18" stroke="#ff5c5c" strokeWidth="2" opacity="0.72" />
          <circle cx="678" cy="436" r="6.5" fill="#ff5c5c" stroke="#1a1d17" strokeWidth="2.2" />
        </g>

        {/* Lower Dark Radar Hub Marker (Matching reference dark circular white-bolt pin) */}
        <g transform="translate(588, 594)">
          <circle r="22" fill="#16181a" stroke="rgba(244,243,237,0.45)" strokeWidth="2" />
          <path d="M2-10L-7 2h6l-2 9 9-12h-6l2-9z" fill="#f6f5ef" />
        </g>
      </svg>

      {/* Interactive Zoom Controls (+ / - / Reset) on Left Rim of World Map */}
      <div className="hud-map-zoom" role="group" aria-label="Map zoom controls">
        <button
          type="button"
          aria-label="Zoom in world map"
          onClick={() => setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out world map"
          onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
        >
          −
        </button>
        <button type="button" aria-label="Reset world map zoom" onClick={() => setZoomIdx(0)}>
          ◎
        </button>
      </div>
    </div>
  );
}
