export type HudIconName =
  | "radar"
  | "terminal"
  | "shield"
  | "nodes"
  | "network"
  | "casefile"
  | "graph"
  | "vault"
  | "intel"
  | "workflow"
  | "scan"
  | "sliders";

/**
 * 100% original minimal industrial-geometric SVG icons for AEGIS workspaces (Section 7.1).
 */
export function HudIcon({ name, size = 18 }: { name: HudIconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "square" as const,
    strokeLinejoin: "miter" as const,
    "aria-hidden": true
  };

  switch (name) {
    case "radar":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4" strokeDasharray="2 2" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M12 12l5-5" />
        </svg>
      );
    case "terminal":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" />
          <path d="M7 9l3 3-3 3M12 15h5" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
          <path d="M12 8v5M12 16h.01" />
        </svg>
      );
    case "nodes":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="7" height="6" />
          <rect x="14" y="4" width="7" height="6" />
          <rect x="8.5" y="14" width="7" height="6" />
          <path d="M6.5 10v2h11v-2M12 12v2" />
        </svg>
      );
    case "network":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3.5 9h17M3.5 15h17" />
        </svg>
      );
    case "casefile":
      return (
        <svg {...common}>
          <path d="M3 7h7l2 2h9v10H3V7z" />
          <path d="M8 14h8" />
        </svg>
      );
    case "graph":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="18" cy="7" r="2.5" />
          <circle cx="7" cy="18" r="2.5" />
          <circle cx="17" cy="17" r="2.5" />
          <path d="M8.5 6.4l7 0.4M7.2 8.2l8.1 7.1M9.5 17.6l5-0.4" />
        </svg>
      );
    case "vault":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" />
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 8.5V6M12 18v-2.5M8.5 12H6M18 12h-2.5" />
        </svg>
      );
    case "intel":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="6" rx="7" ry="2.5" />
          <path d="M5 6v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6" />
          <path d="M5 12v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6" />
        </svg>
      );
    case "workflow":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="6" height="5" />
          <rect x="15" y="4" width="6" height="5" />
          <rect x="9" y="15" width="6" height="5" />
          <path d="M9 6.5h6M18 9v3h-6v3" />
        </svg>
      );
    case "scan":
      return (
        <svg {...common}>
          <path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4" />
          <circle cx="12" cy="12" r="3" />
          <path d="M4 12h4M16 12h4" />
        </svg>
      );
    case "sliders":
      return (
        <svg {...common}>
          <path d="M4 7h16M4 12h16M4 17h16" />
          <circle cx="9" cy="7" r="2" fill="var(--aegis-bg-canvas)" />
          <circle cx="15" cy="12" r="2" fill="var(--aegis-bg-canvas)" />
          <circle cx="11" cy="17" r="2" fill="var(--aegis-bg-canvas)" />
        </svg>
      );
  }
}
