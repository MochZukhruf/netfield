/**
 * Original glowing signal-yellow tactical sector & lab topology map rendered inside
 * the giant circular Endfield-style center lens (100% original SVG geometry).
 */
export function TacticalLensMap() {
  return (
    <svg
      viewBox="0 0 360 220"
      width="100%"
      height="196"
      fill="none"
      role="img"
      aria-label="Synthetic lab topology tactical map"
      style={{ filter: "drop-shadow(0 8px 20px rgba(229, 232, 59, 0.24))" }}
    >
      <defs>
        <linearGradient id="aegisMapGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#eff249" />
          <stop offset="55%" stopColor="#d9dc2c" />
          <stop offset="100%" stopColor="#a7ad1c" />
        </linearGradient>
        <linearGradient id="aegisMapEdge" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#5c6112" />
          <stop offset="100%" stopColor="#262809" />
        </linearGradient>
      </defs>

      {/* Subtle northern & southern dark terrain contours */}
      <path
        d="M12 42 L74 28 L138 34 L182 18 L244 26 L308 16 L348 36 L332 62 L276 58 L224 68 L150 58 L70 64 L18 58 Z"
        fill="rgba(245,245,240,0.06)"
        stroke="rgba(245,245,240,0.12)"
        strokeWidth="1"
      />
      <path
        d="M96 178 L156 174 L214 188 L266 206 L190 212 L134 202 Z"
        fill="rgba(245,245,240,0.05)"
        stroke="rgba(245,245,240,0.1)"
        strokeWidth="1"
      />

      {/* 3D Extruded Bottom Shadow of Illuminated Primary Sector */}
      <path
        d="M42 78 L98 70 L166 74 L228 66 L296 58 L322 76 L312 108 L286 138 L264 176 L246 170 L238 148 L194 152 L166 174 L144 154 L94 148 L56 132 L36 102 Z"
        transform="translate(0, 7)"
        fill="url(#aegisMapEdge)"
      />

      {/* Illuminated Signal-Yellow Tactical Sector Silhouette */}
      <path
        d="M42 78 L98 70 L166 74 L228 66 L296 58 L322 76 L312 108 L286 138 L264 176 L246 170 L238 148 L194 152 L166 174 L144 154 L94 148 L56 132 L36 102 Z"
        fill="url(#aegisMapGold)"
        stroke="#f8fa8c"
        strokeWidth="1.2"
      />

      {/* Internal Sector Mesh & Telemetry Links */}
      <path
        d="M98 70 L118 148 M166 74 L166 172 M228 66 L216 148 M46 106 L312 96"
        stroke="rgba(20, 23, 24, 0.22)"
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <path
        d="M114 106 L194 94 L258 118 L174 134 Z"
        stroke="#151819"
        strokeWidth="1.2"
        strokeDasharray="4 3"
        opacity="0.7"
      />

      {/* Lab Endpoint Nodes inside Sector */}
      <g>
        <circle cx="114" cy="106" r="5" fill="#151819" stroke="#f5f5f0" strokeWidth="1.5" />
        <circle cx="114" cy="106" r="10" stroke="#151819" strokeWidth="1" strokeDasharray="2 2" opacity="0.65" />
        <text x="124" y="102" fill="#151819" fontSize="8" fontFamily="monospace" fontWeight="700">
          WIN-01
        </text>
      </g>

      <g>
        <circle cx="258" cy="118" r="5" fill="#151819" stroke="#f5f5f0" strokeWidth="1.5" />
        <circle cx="258" cy="118" r="10" stroke="#151819" strokeWidth="1" strokeDasharray="2 2" opacity="0.65" />
        <text x="218" y="132" fill="#151819" fontSize="8" fontFamily="monospace" fontWeight="700">
          LNX-01
        </text>
      </g>

      <g>
        <circle cx="194" cy="94" r="4" fill="#ff5c5c" stroke="#151819" strokeWidth="1.5" />
        <text x="190" y="84" fill="#151819" fontSize="7.5" fontFamily="monospace" fontWeight="800">
          DET-01
        </text>
      </g>

      {/* Secondary minor telemetry beacons */}
      <circle cx="174" cy="134" r="2.6" fill="#151819" opacity="0.75" />
      <circle cx="76" cy="118" r="2.6" fill="#151819" opacity="0.75" />
      <circle cx="288" cy="84" r="2.6" fill="#151819" opacity="0.75" />
    </svg>
  );
}
