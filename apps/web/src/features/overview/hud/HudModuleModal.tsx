"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { HudIcon } from "@/components/security/HudIcons";
import { AssetsWorkspace } from "@/features/assets/AssetsWorkspace";
import { LoginWorkspace } from "@/features/auth/LoginWorkspace";
import { EventLogWorkspace } from "@/features/events/EventLogWorkspace";
import { SettingsWorkspace } from "@/features/settings/SettingsWorkspace";
import { AEGIS_WORKSPACES, type WorkspaceDefinition } from "@/lib/workspaces";

export type ModalOrigin = "right" | "bottom" | "profile" | "center";

export interface HudModuleModalProps {
  activeHref: string | null;
  origin?: ModalOrigin;
  onSelectHref: (href: string) => void;
  onClose: () => void;
}

interface ScheduledSpecInfo {
  requirement: string;
  milestone: string;
  summary: string;
  capabilities: string[];
}

const SCHEDULED_SPECS: Record<string, ScheduledSpecInfo> = {
  "/detections": {
    requirement: "FR-04 / FR-05 · P0",
    milestone: "Milestone M4 — Detection Engineering",
    summary:
      "Versioned YAML/JSON rule DSL (Sigma-inspired, no arbitrary code execution) with threshold/time-window matching, ATT&CK mapping, and reproducible match explanations.",
    capabilities: [
      "DET-01..05 validated positive & negative detection fixtures",
      "Rule lifecycle management (draft -> enabled -> disabled -> archived)",
      "In-console fixture test runner before enabling production rules",
      "Finding deduplication & analyst triage with mandatory false-positive rationale"
    ]
  },
  "/incidents": {
    requirement: "FR-07 · P0",
    milestone: "Milestone M5 — SOC Incident Workflow",
    summary:
      "Unified incident case tracker connecting findings, raw/normalized event timelines, analyst notes, closure rationales, and auditable report export.",
    capabilities: [
      "Open, investigate, contain, and close incident cases with audit trail",
      "Link multiple findings & correlated events into a unified UTC timeline",
      "Collaborative investigation notes (`case_notes`) & case ownership",
      "Structured JSON / Markdown incident report export"
    ]
  },
  "/network": {
    requirement: "FR-10 · P1",
    milestone: "Milestone M6 — Tactical Network (NDR)",
    summary:
      "Network telemetry ingestion from Suricata EVE JSON and Zeek flows/DNS with sensor provenance and interactive topology visualization.",
    capabilities: [
      "Suricata EVE JSON alert & Zeek connection/DNS log normalization",
      "Sensor health & provenance tracking per authorized network segment",
      "Metadata-first telemetry (no raw packet payload capture by default)"
    ]
  },
  "/investigations": {
    requirement: "FR-11 / FR-13 · P1",
    milestone: "Milestone M6 — Threat Hunting & XDR",
    summary:
      "Cross-source entity correlation and interactive graph pivoting across processes, hosts, identities, and network connections.",
    capabilities: [
      "Cytoscape.js interactive entity relationship graph",
      "Saved hunting queries with bounded execution limits",
      "Pivot workflow: process -> endpoint -> connection -> related events"
    ]
  },
  "/evidence": {
    requirement: "FR-14 / SEC-07 · P1",
    milestone: "Milestone M7 — DFIR Evidence Vault",
    summary:
      "Forensic artifact intake preserving original bytes with SHA-256 tamper verification, custody ledger, and signed export manifests.",
    capabilities: [
      "SHA-256 integrity hashing (1-byte modification triggers tamper failure)",
      "Immutable chain-of-custody entries for every evidence access & export",
      "Case-held retention lock excluded from ordinary SIEM log purge"
    ]
  },
  "/intelligence": {
    requirement: "FR-12 · P1",
    milestone: "Milestone M7 — Threat Intelligence & IOCs",
    summary:
      "Structured IOC repository (hashes, IPs, domains) with source provenance, confidence scoring, and strict expiry enforcement.",
    capabilities: [
      "IOC import with provenance, version, and confidence metadata",
      "Automated matching against normalized endpoint & network events",
      "Expired IOCs automatically suppressed from active alerting"
    ]
  },
  "/automation": {
    requirement: "FR-15 / SEC-09 · P1",
    milestone: "Milestone M8 — Controlled SOAR Playbooks",
    summary:
      "Versioned response playbooks with mandatory dry-run, allowlisted typed actions, idempotency, rollback, and explicit human approval.",
    capabilities: [
      "Response actions remain disabled by default (no autonomous containment)",
      "Requires explicit `response:approve` per-user permission grant",
      "No arbitrary remote shell — allowlisted typed actions with TTL & rollback"
    ]
  },
  "/vulnerabilities": {
    requirement: "FR-16..21 · P2",
    milestone: "Milestone M9 — Vulnerability & Posture",
    summary:
      "Authorized scanner ingestion (e.g. Trivy) mapping CVE/CVSS findings to managed assets with remediation tracking.",
    capabilities: [
      "Ingest Trivy / authorized scanner results with scan timestamp & source",
      "Asset linkage via stable `asset_id` and affected package version tracking",
      "Explicit coverage/unknown posture labeling without false compliance claims"
    ]
  }
};

const MODAL_PILL_MODULES = [
  ...AEGIS_WORKSPACES.filter((w) => w.href !== "/overview"),
  {
    code: "AUTH",
    href: "/login",
    title: "Sign In",
    shortLabel: "LOGIN",
    subtitle: "Operator authentication & one-time Administrator bootstrap",
    priority: "P0" as const,
    milestone: "M2",
    status: "ACTIVE" as const,
    tier: "secondary" as const,
    icon: "shield" as const
  }
];

function getModuleMeta(href: string): WorkspaceDefinition | (typeof MODAL_PILL_MODULES)[number] {
  const found = MODAL_PILL_MODULES.find((item) => item.href === href);
  if (found) return found;
  return MODAL_PILL_MODULES[0];
}

function getEnterVector(origin: ModalOrigin): { x: string; y: string } {
  switch (origin) {
    case "right":
      return { x: "36px", y: "10px" };
    case "bottom":
      return { x: "0px", y: "34px" };
    case "profile":
      return { x: "-28px", y: "24px" };
    default:
      return { x: "0px", y: "18px" };
  }
}

export function HudModuleModal({
  activeHref,
  origin = "right",
  onSelectHref,
  onClose
}: HudModuleModalProps) {
  const [renderedHref, setRenderedHref] = useState<string | null>(activeHref);
  const [phase, setPhase] = useState<"closed" | "open" | "closing">(activeHref ? "open" : "closed");
  const [swapState, setSwapState] = useState<"idle" | "leaving" | "entering">("idle");
  const closeTimerRef = useRef<number | null>(null);
  const swapTimerRef = useRef<number | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const clearTimers = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (swapTimerRef.current !== null) {
      window.clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }
  }, []);

  // Synchronize open / close / in-modal module switch with EndfieldHUD timing:
  // - Enter: 380ms E (cubic-bezier(0.2, 0.8, 0.2, 1))
  // - Leave / bandOut: 200ms ease-in
  // - Module swap (HUDPageSwap): 130ms leave -> 280ms directional enter
  useEffect(() => {
    if (activeHref) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }

      if (phase === "closed" || !renderedHref) {
        setRenderedHref(activeHref);
        setSwapState("idle");
        setPhase("open");
      } else if (activeHref !== renderedHref) {
        if (swapTimerRef.current !== null) {
          window.clearTimeout(swapTimerRef.current);
        }
        setPhase("open");
        setSwapState("leaving");
        swapTimerRef.current = window.setTimeout(() => {
          setRenderedHref(activeHref);
          setSwapState("entering");
          if (panelRef.current) {
            const body = panelRef.current.querySelector<HTMLElement>(".hud-modal-body");
            if (body) body.scrollTop = 0;
          }
          swapTimerRef.current = window.setTimeout(() => {
            setSwapState("idle");
            swapTimerRef.current = null;
          }, 300);
        }, 130);
      } else if (phase === "closing") {
        setPhase("open");
      }
    } else if (phase !== "closed") {
      setPhase("closing");
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        setPhase("closed");
        setRenderedHref(null);
        setSwapState("idle");
        closeTimerRef.current = null;
      }, 210);
    }
  }, [activeHref, phase, renderedHref]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Mark body state so background wheel listeners (HudRightWing) pause cleanly while modal is open
  useEffect(() => {
    const isVisible = phase !== "closed";
    document.body.dataset.hudModalOpen = isVisible ? "true" : "false";
    return () => {
      document.body.dataset.hudModalOpen = "false";
    };
  }, [phase]);

  // Escape dismisses ONLY when no nested ScreenSpaceOverlay inspection drawer is open above it
  useEffect(() => {
    if (phase !== "open") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const nestedDrawer = document.querySelector(".screen-space-backdrop");
      if (nestedDrawer) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, onClose]);

  if (phase === "closed" || !renderedHref) {
    return null;
  }

  const meta = getModuleMeta(renderedHref);
  const vector = getEnterVector(origin);
  const scheduledInfo = SCHEDULED_SPECS[renderedHref];

  const renderModuleBody = () => {
    switch (renderedHref) {
      case "/events":
        return <EventLogWorkspace />;
      case "/assets":
        return <AssetsWorkspace />;
      case "/settings":
        return <SettingsWorkspace />;
      case "/login":
        return <LoginWorkspace onAuthenticated={() => onSelectHref("/settings")} />;
      default:
        return (
          <div className="hud-modal-scheduled">
            <div className="hud-modal-scheduled-hero">
              <div className="hud-modal-scheduled-badge">
                <span>{scheduledInfo?.requirement ?? `${meta.priority} · ${meta.milestone}`}</span>
                <span>{scheduledInfo?.milestone ?? meta.milestone}</span>
              </div>
              <h3>{meta.title}</h3>
              <p>{scheduledInfo?.summary ?? meta.subtitle}</p>
            </div>

            {scheduledInfo && (
              <div className="hud-modal-cap-grid">
                {scheduledInfo.capabilities.map((cap, index) => (
                  <div className="hud-modal-cap-card" key={cap}>
                    <span className="hud-modal-cap-idx">0{index + 1}</span>
                    <span>{cap}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="hud-modal-scheduled-actions">
              <button
                type="button"
                className="aegis-btn aegis-btn-accent"
                onClick={() => onSelectHref("/events")}
              >
                OPEN EVENT LOG
              </button>
              <button
                type="button"
                className="aegis-btn"
                onClick={() => onSelectHref("/assets")}
              >
                OPEN ASSET ROSTER (M2 LIVE)
              </button>
              <button
                type="button"
                className="aegis-btn"
                onClick={() => onSelectHref("/settings")}
              >
                OPEN SETTINGS &amp; AUDIT (M2 LIVE)
              </button>
            </div>
          </div>
        );
    }
  };

  return (
    <div
      className="hud-modal-backdrop"
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.title} floating tactical workspace`}
      data-hud-floating-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="hud-modal-glass"
        data-phase={phase}
        style={
          {
            "--ef-enter-x": vector.x,
            "--ef-enter-y": vector.y
          } as React.CSSProperties
        }
      >
        {/* Endfield corner L-brackets & luminous top refraction edge */}
        <span className="hud-modal-corner hud-modal-corner-tl" aria-hidden="true" />
        <span className="hud-modal-corner hud-modal-corner-tr" aria-hidden="true" />
        <span className="hud-modal-corner hud-modal-corner-bl" aria-hidden="true" />
        <span className="hud-modal-corner hud-modal-corner-br" aria-hidden="true" />
        <span className="hud-modal-flicker-bar" aria-hidden="true" />

        {/* Authentic EndfieldHUD Module Header (HUDDesignHeader.swift) */}
        <header className="hud-modal-header">
          <div className="hud-modal-crumb-row">
            <div className="hud-modal-crumbs">
              <span>{"// HUD"}</span>
              <span>/</span>
              <span>{meta.priority}</span>
              <span>/</span>
              <span className="hud-modal-crumb-current">{meta.shortLabel}</span>
            </div>
            <div className="hud-modal-code-cluster">
              <span>{meta.code}</span>
              <span className="hud-modal-hatch" aria-hidden="true" />
            </div>
          </div>

          <div className="hud-modal-title-row">
            <div className="hud-modal-title-wrap" key={renderedHref}>
              <span className="hud-modal-title-icon" aria-hidden="true">
                <HudIcon name={meta.icon} size={20} />
              </span>
              <div className="hud-modal-title-stack">
                <h2 className="hud-modal-title">{meta.title}</h2>
                <span className="hud-modal-subtitle">{meta.subtitle}</span>
              </div>
            </div>

            <div className="hud-modal-header-actions">
              <Link
                href={renderedHref}
                className="hud-modal-action-btn"
                title={`Open ${meta.title} as full page`}
              >
                FULL VIEW ↗
              </Link>
              <button
                type="button"
                className="hud-modal-close-btn"
                onClick={onClose}
                aria-label={`Close ${meta.title} modal`}
              >
                <span>ESC</span>
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          </div>

          {/* Signature Endfield Yellow-Lead Rule Line + Tick Ladder + Counter Plate */}
          <div className="hud-modal-rule" key={`rule-${renderedHref}`}>
            <span className="hud-modal-rule-lead" aria-hidden="true" />
            <span className="hud-modal-rule-line" aria-hidden="true" />
            <span className="hud-modal-rule-ladder" aria-hidden="true" />
            <span className="hud-modal-rule-counter">
              {meta.status === "ACTIVE" ? `LIVE · ${meta.milestone}` : `PLANNED · ${meta.milestone}`}
            </span>
          </div>

          {/* In-Modal Quick Switcher Rail */}
          <nav className="hud-modal-switcher" aria-label="Switch floating module">
            {MODAL_PILL_MODULES.map((item) => {
              const isActive = item.href === renderedHref;
              return (
                <button
                  key={item.href}
                  type="button"
                  className="hud-modal-pill"
                  data-active={isActive ? "true" : "false"}
                  onClick={() => onSelectHref(item.href)}
                >
                  <HudIcon name={item.icon} size={13} />
                  <span>{item.title}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Scrollable Glass Content Viewport with HUDPageSwap Transition */}
        <div className="hud-modal-body" data-swap={swapState}>
          {renderModuleBody()}
        </div>
      </div>
    </div>
  );
}
