/**
 * Original glowing signal-yellow tactical sector & lab topology map rendered inside
 * the giant circular Endfield-style center lens (100% original SVG geometry).
 */
export function TacticalLensMap({ motionEnabled = true }: { motionEnabled?: boolean }) {
  return (
    <svg
      viewBox="0 0 360 226"
      width="100%"
      height="208"
      fill="none"
      role="img"
      aria-label="Synthetic lab topology tactical map"
      style={{ filter: "drop-shadow(0 10px 24px rgba(229, 232, 59, 0.28))" }}
    >
      <defs>
        <linearGradient id="aegisMapGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f5f85a" />
          <stop offset="52%" stopColor="#dde02e" />
          <stop offset="100%" stopColor="#a9b01b" />
        </linearGradient>
        <linearGradient id="aegisMapEdge" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#656a12" />
          <stop offset="100%" stopColor="#262809" />
        </linearGradient>
        <linearGradient id="aegisRadarSweep" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(229, 232, 59, 0)" />
          <stop offset="100%" stopColor="rgba(229, 232, 59, 0.2)" />
        </linearGradient>
      </defs>

      {/* Subtle northern & southern topographic dark contours */}
      <path
        d="M14 40 L74 26 L138 32 L184 16 L246 24 L310 14 L348 34 L334 62 L276 58 L224 68 L150 58 L70 64 L18 58 Z"
        fill="rgba(245,245,240,0.055)"
        stroke="rgba(245,245,240,0.13)"
        strokeWidth="1"
      />
      <path
        d="M92 184 L156 178 L216 192 L270 212 L192 218 L132 208 Z"
        fill="rgba(245,245,240,0.045)"
        stroke="rgba(245,245,240,0.1)"
        strokeWidth="1"
      />

      {/* Concentric topographic range rings behind sector */}
      <ellipse cx="180" cy="116" rx="146" ry="72" stroke="rgba(245,245,240,0.08)" strokeWidth="1" strokeDasharray="3 6" />
      <ellipse cx="180" cy="116" rx="96" ry="48" stroke="rgba(245,245,240,0.09)" strokeWidth="1" />

      {/* 3D Extruded Bottom Shadow of Illuminated Primary Sector */}
      <path
        d="M36 78 L98 68 L166 72 L230 64 L300 56 L326 76 L316 112 L288 142 L266 180 L248 174 L240 150 L194 154 L166 178 L142 156 L92 150 L52 134 L30 102 Z"
        transform="translate(0, 8)"
        fill="url(#aegisMapEdge)"
      />

      {/* Illuminated Signal-Yellow Tactical Sector Silhouette */}
      <path
        d="M36 78 L98 68 L166 72 L230 64 L300 56 L326 76 L316 112 L288 142 L266 180 L248 174 L240 150 L194 154 L166 178 L142 156 L92 150 L52 134 L30 102 Z"
        fill="url(#aegisMapGold)"
        stroke="#fbff9c"
        strokeWidth="1.25"
      />

      {/* Internal Sector Contour Lines & Telemetry Mesh */}
      <path
        d="M98 68 L118 150 M166 72 L166 176 M230 64 L216 150 M42 108 L314 96"
        stroke="rgba(20, 23, 24, 0.22)"
        strokeWidth="0.9"
        strokeDasharray="3 3"
      />
      <path
        d="M112 108 L194 94 L258 118 L174 136 Z"
        stroke="#151819"
        strokeWidth="1.3"
        strokeDasharray="4 3"
        opacity="0.72"
      />

      {/* Subtle radar scanline across sector */}
      {motionEnabled ? (
        <rect
          x="32"
          y="58"
          width="36"
          height="122"
          fill="url(#aegisRadarSweep)"
          className="hud-map-sweep"
        />
      ) : null}

      {/* Primary Lab Endpoint Nodes inside Sector */}
      <g>
        <circle cx="112" cy="108" r="11" stroke="#151819" strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
        <circle cx="112" cy="108" r="4.8" fill="#151819" stroke="#f5f5f0" strokeWidth="1.5" />
        <text x="124" y="103" fill="#151819" fontSize="8" fontFamily="monospace" fontWeight="800">
          WIN-01
        </text>
      </g>

      <g>
        <circle cx="258" cy="118" r="11" stroke="#151819" strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
        <circle cx="258" cy="118" r="4.8" fill="#151819" stroke="#f5f5f0" strokeWidth="1.5" />
        <text x="218" y="133" fill="#151819" fontSize="8" fontFamily="monospace" fontWeight="800">
          LNX-01
        </text>
      </g>

      <g>
        <circle cx="194" cy="94" r="9" stroke="#ff5c5c" strokeWidth="1.2" opacity="0.7" />
        <circle cx="194" cy="94" r="4" fill="#ff5c5c" stroke="#151819" strokeWidth="1.4" />
        <text x="186" y="82" fill="#151819" fontSize="7.5" fontFamily="monospace" fontWeight="900">
          DET-01
        </text>
      </g>

      {/* Secondary telemetry beacons */}
      <circle cx="174" cy="136" r="2.6" fill="#151819" opacity="0.75" />
      <circle cx="72" cy="118" r="2.6" fill="#151819" opacity="0.75" />
      <circle cx="288" cy="84" r="2.6" fill="#151819" opacity="0.75" />
    </svg>
  );
}
