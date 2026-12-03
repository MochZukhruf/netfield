import type { HudIconName } from "@/components/security/HudIcons";

export interface WorkspaceDefinition {
  code: string;
  href: string;
  title: string;
  shortLabel: string;
  subtitle: string;
  priority: "P0" | "P1" | "P2";
  milestone: string;
  status: "ACTIVE" | "SCHEDULED";
  tier: "primary" | "secondary";
  icon: HudIconName;
  orbitSlot?: 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * Complete 12-workspace registry aligned 1:1 with AEGIS Specification Section 7.1.
 */
export const AEGIS_WORKSPACES: WorkspaceDefinition[] = [
  {
    code: "MOD-01",
    href: "/events",
    title: "Event Log",
    shortLabel: "EVENTS",
    subtitle: "Durable SIEM ingestion, PostgreSQL search, quarantine & audited raw access",
    priority: "P0",
    milestone: "M3",
    status: "ACTIVE",
    tier: "primary",
    icon: "terminal",
    orbitSlot: 1
  },
  {
    code: "MOD-02",
    href: "/detections",
    title: "Detections",
    shortLabel: "RULES",
    subtitle: "Versioned rule DSL, DET-01..05 fixtures, ATT&CK & triage",
    priority: "P0",
    milestone: "M4",
    status: "SCHEDULED",
    tier: "primary",
    icon: "shield",
    orbitSlot: 2
  },
  {
    code: "MOD-03",
    href: "/assets",
    title: "Asset Roster",
    shortLabel: "ASSETS",
    subtitle: "Stable endpoint identities, one-time token enrollment & heartbeat status",
    priority: "P0",
    milestone: "M2",
    status: "ACTIVE",
    tier: "primary",
    icon: "nodes",
    orbitSlot: 3
  },
  {
    code: "MOD-04",
    href: "/incidents",
    title: "Incidents",
    shortLabel: "CASES",
    subtitle: "Case mission tracker, linked findings, notes & timeline export",
    priority: "P0",
    milestone: "M5",
    status: "SCHEDULED",
    tier: "primary",
    icon: "casefile",
    orbitSlot: 4
  },
  {
    code: "MOD-05",
    href: "/network",
    title: "Tactical Network",
    shortLabel: "NDR",
    subtitle: "Suricata EVE JSON, Zeek flows, DNS & sensor health",
    priority: "P1",
    milestone: "M6",
    status: "SCHEDULED",
    tier: "secondary",
    icon: "network",
    orbitSlot: 5
  },
  {
    code: "MOD-06",
    href: "/investigations",
    title: "Investigations",
    shortLabel: "HUNT",
    subtitle: "Entity graph, saved queries & cross-source pivots",
    priority: "P1",
    milestone: "M6",
    status: "SCHEDULED",
    tier: "secondary",
    icon: "graph"
  },
  {
    code: "MOD-07",
    href: "/evidence",
    title: "Evidence Vault",
    shortLabel: "DFIR",
    subtitle: "SHA-256 intake, custody ledger & forensic manifests",
    priority: "P1",
    milestone: "M7",
    status: "SCHEDULED",
    tier: "secondary",
    icon: "vault"
  },
  {
    code: "MOD-08",
    href: "/intelligence",
    title: "Threat Intel",
    shortLabel: "IOC",
    subtitle: "IOC provenance, confidence, expiry & hash/IP matching",
    priority: "P1",
    milestone: "M7",
    status: "SCHEDULED",
    tier: "secondary",
    icon: "intel"
  },
  {
    code: "MOD-09",
    href: "/automation",
    title: "Automation",
    shortLabel: "SOAR",
    subtitle: "Allowlisted playbooks, dry-run & explicit human approval",
    priority: "P1",
    milestone: "M8",
    status: "SCHEDULED",
    tier: "secondary",
    icon: "workflow"
  },
  {
    code: "MOD-10",
    href: "/vulnerabilities",
    title: "Vulnerabilities",
    shortLabel: "CVE",
    subtitle: "Trivy/authorized scanner results & asset remediation",
    priority: "P2",
    milestone: "M9",
    status: "SCHEDULED",
    tier: "secondary",
    icon: "scan"
  },
  {
    code: "MOD-11",
    href: "/settings",
    title: "Spatial & Config",
    shortLabel: "CONFIG",
    subtitle: "Cursor/gyro calibration, RBAC roles, agents & health",
    priority: "P0",
    milestone: "M1/M2",
    status: "ACTIVE",
    tier: "secondary",
    icon: "sliders",
    orbitSlot: 6
  },
  {
    code: "MOD-12",
    href: "/overview",
    title: "Command Watch",
    shortLabel: "WATCH",
    subtitle: "Orbital spatial command center & live telemetry summary",
    priority: "P0",
    milestone: "M1",
    status: "ACTIVE",
    tier: "secondary",
    icon: "radar"
  }
];
