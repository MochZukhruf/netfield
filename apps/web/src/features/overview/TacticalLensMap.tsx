/**
 * Full-bleed 448x448 topographic architectural sector map rendered edge-to-edge inside the circular lens:
 * dense dark-slate contour lines, hatched glowing signal-yellow core lab sector with 3D extrusion,
 * vertical optical beacon beam, directional pointer arrow, and live synthetic node beacons.
 */
export function TacticalLensMap({ motionEnabled = true }: { motionEnabled?: boolean }) {
  return (
    <svg
      viewBox="0 0 448 448"
      width="448"
      height="448"
      fill="none"
      role="img"
      aria-label="Synthetic lab topology tactical map"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    >
      <defs>
        <pattern id="aegisSectorHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(22, 24, 16, 0.22)" strokeWidth="1.2" />
        </pattern>
        <linearGradient id="aegisMapGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(242, 245, 76, 0.86)" />
          <stop offset="55%" stopColor="rgba(216, 218, 46, 0.82)" />
          <stop offset="100%" stopColor="rgba(164, 168, 28, 0.78)" />
        </linearGradient>
        <linearGradient id="aegisMapExtrude" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgba(108, 112, 20, 0.9)" />
          <stop offset="100%" stopColor="rgba(42, 45, 12, 0.92)" />
        </linearGradient>
        <linearGradient id="aegisLightBeam" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgba(242, 248, 92, 0)" />
          <stop offset="65%" stopColor="rgba(242, 248, 92, 0.36)" />
          <stop offset="100%" stopColor="rgba(255, 255, 160, 0.88)" />
        </linearGradient>
      </defs>

      {/* Full-bleed dark-slate architectural topographic contour lines */}
      <g stroke="rgba(245, 245, 240, 0.085)" strokeWidth="1">
        <path d="M-10 86 L92 64 L180 78 L272 44 L368 62 L460 40" />
        <path d="M-10 116 L84 96 L168 112 L264 78 L364 96 L460 72" />
        <path d="M-10 152 L74 136 L146 154 L250 118 L352 134 L460 114" />
        <path d="M-10 296 L78 278 L166 312 L264 294 L358 318 L460 288" />
        <path d="M-10 332 L92 316 L178 348 L276 332 L366 356 L460 326" />
        <path d="M-10 368 L112 356 L196 382 L288 368 L382 390 L460 362" />
        {/* Topographic architectural blocks */}
        <path d="M46 156 L112 138 L128 196 L64 218 Z" fill="rgba(245,245,240,0.035)" />
        <path d="M312 88 L388 104 L372 162 L298 148 Z" fill="rgba(245,245,240,0.04)" />
        <path d="M84 316 L162 304 L182 356 L98 372 Z" fill="rgba(245,245,240,0.035)" />
      </g>

      {/* Concentric optical range grid */}
      <circle cx="224" cy="224" r="196" stroke="rgba(245,245,240,0.08)" strokeWidth="1" />
      <circle cx="224" cy="224" r="146" stroke="rgba(245,245,240,0.08)" strokeWidth="1" strokeDasharray="3 8" />
      <line x1="20" y1="224" x2="428" y2="224" stroke="rgba(245,245,240,0.05)" strokeWidth="1" />
      <line x1="224" y1="20" x2="224" y2="428" stroke="rgba(245,245,240,0.05)" strokeWidth="1" />

      {/* 3D Extruded Depth Base of Illuminated Yellow Core Sector */}
      <path
        d="M108 166 L166 116 L246 106 L282 128 L276 164 L326 168 L354 236 L304 242 L292 310 L204 328 L138 308 L104 246 Z"
        transform="translate(0, 10)"
        fill="url(#aegisMapExtrude)"
      />

      {/* Glowing Hatched Signal-Yellow Architectural Facility Sector (Endfield LA BASE style) */}
      <path
        d="M108 166 L166 116 L246 106 L282 128 L276 164 L326 168 L354 236 L304 242 L292 310 L204 328 L138 308 L104 246 Z"
        fill="url(#aegisMapGold)"
        stroke="#fbffa6"
        strokeWidth="1.5"
      />
      <path
        d="M108 166 L166 116 L246 106 L282 128 L276 164 L326 168 L354 236 L304 242 L292 310 L204 328 L138 308 L104 246 Z"
        fill="url(#aegisSectorHatch)"
      />

      {/* Architectural Sub-Zone Structures inside the Yellow Sector */}
      <g stroke="rgba(21, 24, 25, 0.34)" strokeWidth="1" fill="rgba(255, 255, 210, 0.14)">
        <rect x="174" y="136" width="52" height="32" />
        <rect x="148" y="246" width="58" height="44" />
        <path d="M236 186 L296 186 L310 228 L244 228 Z" />
      </g>

      {/* Network Telemetry Paths connecting Lab Endpoints */}
      <path
        d="M156 218 L216 196 L282 238 L224 268 Z"
        stroke="#141718"
        strokeWidth="1.3"
        strokeDasharray="4 3"
        opacity="0.72"
      />

      {/* Vertical Glowing Optical Beacon Beam (Exact LA BASE vertical light beam!) */}
      <polygon
        points="204,76 218,76 222,196 210,196"
        fill="url(#aegisLightBeam)"
        opacity={motionEnabled ? "0.95" : "0.7"}
      />
      {/* Crisp White Directional Pointer Marker at Beam Base */}
      <polygon
        points="216,184 226,204 216,199 208,205"
        fill="#ffffff"
        stroke="#141718"
        strokeWidth="1.4"
      />

      {/* Centered Crisp Sector Title inside Yellow Zone */}
      <text
        x="248"
        y="224"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="13"
        fontFamily="monospace"
        fontWeight="900"
        letterSpacing="0.16em"
        style={{ filter: "drop-shadow(0 1px 4px rgba(0,0,0,0.75))" }}
      >
        CORE LAB
      </text>

      {/* Glowing Target Ring & Lab Endpoint Nodes */}
      <g>
        <circle cx="282" cy="238" r="18" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
        <circle cx="282" cy="238" r="7" fill="#e5e83b" stroke="#141718" strokeWidth="1.6" />
        <circle cx="282" cy="238" r="2.5" fill="#141718" />
        <text x="282" y="266" textAnchor="middle" fill="#141718" fontSize="8" fontFamily="monospace" fontWeight="900">
          LNX-01
        </text>
      </g>

      <g>
        <circle cx="156" cy="218" r="12" stroke="#141718" strokeWidth="1" strokeDasharray="2 2" opacity="0.65" />
        <circle cx="156" cy="218" r="5" fill="#141718" stroke="#ffffff" strokeWidth="1.5" />
        <text x="156" y="238" textAnchor="middle" fill="#141718" fontSize="8" fontFamily="monospace" fontWeight="900">
          WIN-01
        </text>
      </g>

      <g>
        <circle cx="224" cy="268" r="9" stroke="#ff5c5c" strokeWidth="1.3" opacity="0.8" />
        <circle cx="224" cy="268" r="4" fill="#ff5c5c" stroke="#141718" strokeWidth="1.4" />
        <text x="224" y="286" textAnchor="middle" fill="#141718" fontSize="7.5" fontFamily="monospace" fontWeight="900">
          DET-01
        </text>
      </g>
    </svg>
  );
}
