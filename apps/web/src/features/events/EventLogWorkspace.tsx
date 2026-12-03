"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useAuth } from "@/components/security/AuthProvider";
import { SeverityBadge } from "@/components/security/SeverityBadge";
import { StatePanel } from "@/components/security/StatePanel";
import { FlatWorkspace } from "@/components/spatial/FlatWorkspace";
import { ScreenSpaceOverlay } from "@/components/spatial/ScreenSpaceOverlay";
import { getDemoFixtureBundle, validateEventEnvelope, type EventEnvelope } from "@/lib/eventSchema";

type ViewSimulation = "normal" | "loading" | "error";
type DataSourceMode = "live" | "demo";
type SubTab = "events" | "quarantine";
type TimeWindow = "all" | "15m" | "1h" | "24h" | "7d";

interface LiveEventEnvelope extends EventEnvelope {
  clock_skew_flagged?: boolean;
}

interface QuarantineRecord {
  outbox_id: number;
  raw_event_id: string;
  state: string;
  attempts: number;
  last_error: string;
  created_at: string;
  source_channel: string;
  source_event_id: string;
  sha256_hex: string;
}

interface RawEventDetail {
  id: string;
  source_channel: string;
  epoch: number;
  source_event_id: string;
  observed_at: string;
  received_at: string;
  sha256_hex: string;
  retention_hold: boolean;
  purged_at: string | null;
  raw_text: string;
}

function computeFromIso(windowKey: TimeWindow): string | null {
  const now = Date.now();
  switch (windowKey) {
    case "15m":
      return new Date(now - 15 * 60 * 1000).toISOString();
    case "1h":
      return new Date(now - 60 * 60 * 1000).toISOString();
    case "24h":
      return new Date(now - 24 * 60 * 60 * 1000).toISOString();
    case "7d":
      return new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
    default:
      return null;
  }
}

export function EventLogWorkspace() {
  const { user, hasPermission } = useAuth();
  const bundle = useMemo(() => getDemoFixtureBundle(), []);

  const canReadLive = Boolean(user && hasPermission("events:read"));
  const canReplay = Boolean(user && hasPermission("assets:write"));
  const canReadRaw = Boolean(user && hasPermission("events:read_raw"));
  const canReadQuarantine = Boolean(user && hasPermission("audit:read"));

  const [mode, setMode] = useState<DataSourceMode>("demo");
  const [subTab, setSubTab] = useState<SubTab>("events");
  const [query, setQuery] = useState("");
  const [outcome, setOutcome] = useState<string>("all");
  const [source, setSource] = useState<string>("all");
  const [severity, setSeverity] = useState<string>("all");
  const [timeWindow, setTimeWindow] = useState<TimeWindow>("all");
  const [viewSim, setViewSim] = useState<ViewSimulation>("normal");
  const [selectedEvent, setSelectedEvent] = useState<LiveEventEnvelope | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  // Live PostgreSQL SIEM state
  const [liveEvents, setLiveEvents] = useState<LiveEventEnvelope[]>([]);
  const [liveCursor, setLiveCursor] = useState<string | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [replayBusy, setReplayBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  // Quarantine state
  const [quarantined, setQuarantined] = useState<QuarantineRecord[]>([]);
  const [quarantineLoading, setQuarantineLoading] = useState(false);

  // Restricted raw event inspection state
  const [rawLoading, setRawLoading] = useState(false);
  const [rawDetail, setRawDetail] = useState<RawEventDetail | null>(null);
  const [rawError, setRawError] = useState<string | null>(null);

  // Switch automatically to live DB mode once an authenticated operator session loads
  useEffect(() => {
    if (canReadLive) {
      setMode("live");
    } else {
      setMode("demo");
    }
  }, [canReadLive]);

  const fetchLiveEvents = useCallback(
    async (cursor?: string | null, append: boolean = false) => {
      if (!canReadLive) return;
      setLiveLoading(true);
      setLiveError(null);
      try {
        const params = new URLSearchParams({ limit: "50" });
        if (query.trim()) params.set("q", query.trim());
        if (outcome !== "all") params.set("outcome", outcome);
        if (source !== "all") params.set("source", source);
        if (severity !== "all") params.set("severity", severity);
        const fromIso = computeFromIso(timeWindow);
        if (fromIso) params.set("from", fromIso);
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`/api/v1/events?${params.toString()}`, {
          credentials: "same-origin",
          cache: "no-store"
        });
        const body = (await res.json()) as {
          items?: LiveEventEnvelope[];
          next_cursor?: string | null;
          error?: { code?: string; message?: string };
        };
        if (!res.ok) {
          setLiveError(
            body.error?.message
              ? `[${body.error.code ?? res.status}] ${body.error.message}`
              : `SIEM search failed (${res.status})`
          );
          return;
        }
        setLiveEvents((prev) => (append ? [...prev, ...(body.items ?? [])] : (body.items ?? [])));
        setLiveCursor(body.next_cursor ?? null);
      } catch {
        setLiveError("Network error while querying live SIEM event store");
      } finally {
        setLiveLoading(false);
      }
    },
    [canReadLive, query, outcome, source, severity, timeWindow]
  );

  const fetchQuarantine = useCallback(async () => {
    if (!canReadQuarantine) return;
    setQuarantineLoading(true);
    try {
      const res = await fetch("/api/v1/events/quarantine", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (res.ok) {
        const body = (await res.json()) as { items?: QuarantineRecord[] };
        setQuarantined(body.items ?? []);
      }
    } finally {
      setQuarantineLoading(false);
    }
  }, [canReadQuarantine]);

  useEffect(() => {
    if (mode === "live" && canReadLive) {
      void fetchLiveEvents(null, false);
    }
  }, [mode, canReadLive, fetchLiveEvents]);

  useEffect(() => {
    if (mode === "live" && canReadQuarantine && subTab === "quarantine") {
      void fetchQuarantine();
    }
  }, [mode, canReadQuarantine, subTab, fetchQuarantine]);

  const handleReplayFixtures = async () => {
    setReplayBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/events/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          epoch: 1,
          include_malformed_quarantine_test: true
        })
      });
      const body = (await res.json()) as {
        accepted?: number;
        deduplicated?: number;
        quarantined?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        setBanner(`Replay failed: ${body.error?.message ?? res.status}`);
        return;
      }
      setBanner(
        `Durable SIEM pipeline result — accepted: ${body.accepted ?? 0}, deduplicated: ${body.deduplicated ?? 0}, quarantined: ${body.quarantined ?? 0} (re-click to verify NFR-04 dedup).`
      );
      await Promise.all([fetchLiveEvents(null, false), fetchQuarantine()]);
    } finally {
      setReplayBusy(false);
    }
  };

  const handleFetchRawBytes = async (evt: LiveEventEnvelope) => {
    setRawLoading(true);
    setRawDetail(null);
    setRawError(null);
    try {
      const res = await fetch(`/api/v1/events/${evt.raw_ref}/raw`, {
        credentials: "same-origin",
        cache: "no-store"
      });
      const body = (await res.json()) as {
        raw_event?: RawEventDetail;
        error?: { code?: string; message?: string };
      };
      if (!res.ok) {
        setRawError(
          `[${body.error?.code ?? res.status}] ${body.error?.message ?? "Access denied"}`
        );
        return;
      }
      setRawDetail(body.raw_event ?? null);
    } catch {
      setRawError("Network error while retrieving restricted raw telemetry bytes");
    } finally {
      setRawLoading(false);
    }
  };

  const demoSources = useMemo(
    () => Array.from(new Set(bundle.events.map((e) => e.source))).sort(),
    [bundle.events]
  );

  const liveSources = useMemo(
    () =>
      Array.from(
        new Set([
          "windows.security",
          "windows.sysmon",
          "linux.auth",
          "linux.journald",
          "agent.heartbeat",
          ...liveEvents.map((e) => e.source)
        ])
      ).sort(),
    [liveEvents]
  );

  const sources = mode === "live" ? liveSources : demoSources;

  const demoFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bundle.events.filter((evt) => {
      if (outcome !== "all" && evt.outcome !== outcome) return false;
      if (source !== "all" && evt.source !== source) return false;
      if (severity !== "all" && (evt.severity ?? "info") !== severity) return false;
      if (!q) return true;
      const haystack = [
        evt.source,
        evt.category,
        evt.action,
        evt.source_event_id,
        evt.host?.hostname ?? "",
        evt.actor?.user ?? "",
        evt.actor?.process ?? "",
        evt.network?.source_ip ?? "",
        ...(evt.tags ?? [])
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [bundle.events, outcome, source, severity, query]);

  const activeRows: LiveEventEnvelope[] = mode === "live" ? liveEvents : demoFiltered;

  const openInspection = (item: LiveEventEnvelope, index: number) => {
    setFocusedIndex(index);
    setSelectedEvent(item);
    setRawDetail(null);
    setRawError(null);
  };

  const handleRowKeyDown = (
    event: KeyboardEvent<HTMLTableRowElement>,
    index: number,
    item: LiveEventEnvelope
  ) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = Math.min(activeRows.length - 1, index + 1);
      setFocusedIndex(next);
      const nextEl = document.querySelector<HTMLTableRowElement>(`tr[data-row-index="${next}"]`);
      nextEl?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = Math.max(0, index - 1);
      setFocusedIndex(prev);
      const prevEl = document.querySelector<HTMLTableRowElement>(`tr[data-row-index="${prev}"]`);
      prevEl?.focus();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openInspection(item, index);
    }
  };

  return (
    <FlatWorkspace ariaLabel="Flat SIEM technical event log">
      <div className="aegis-panel">
        <div className="aegis-panel-header">
          <h1 className="aegis-panel-title">
            Technical Event Log — Flat Analyst Mode (FR-03 / UI-08)
          </h1>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <span className="aegis-nav-badge">
              {mode === "live" ? "M3 LIVE POSTGRES SIEM" : "DEMO_ONLY=TRUE"}
            </span>
            {canReadLive ? (
              <>
                <button
                  type="button"
                  className={`aegis-btn ${mode === "live" ? "aegis-btn-accent" : ""}`}
                  onClick={() => setMode("live")}
                >
                  Live DB
                </button>
                <button
                  type="button"
                  className={`aegis-btn ${mode === "demo" ? "aegis-btn-accent" : ""}`}
                  onClick={() => {
                    setMode("demo");
                    setSubTab("events");
                  }}
                >
                  Demo Fixtures
                </button>
              </>
            ) : (
              <Link href="/login" className="aegis-btn">
                Sign In for Live SIEM
              </Link>
            )}
          </div>
        </div>

        <div
          className="aegis-panel-body"
          style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}
        >
          <div style={{ display: "grid", gap: 4, flex: "1 1 220px" }}>
            <label htmlFor="event-search" className="aegis-mono" style={{ fontSize: 11 }}>
              FILTER (HOST / USER / IP / TAG)
            </label>
            <input
              id="event-search"
              type="search"
              className="aegis-input"
              placeholder="e.g. lab-user, 192.0.2.10, DET-01"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div style={{ display: "grid", gap: 4 }}>
            <label htmlFor="event-source" className="aegis-mono" style={{ fontSize: 11 }}>
              SOURCE
            </label>
            <select
              id="event-source"
              className="aegis-select"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              <option value="all">All sources</option>
              {sources.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "grid", gap: 4 }}>
            <label htmlFor="event-outcome" className="aegis-mono" style={{ fontSize: 11 }}>
              OUTCOME
            </label>
            <select
              id="event-outcome"
              className="aegis-select"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
            >
              <option value="all">All outcomes</option>
              <option value="failure">failure</option>
              <option value="success">success</option>
              <option value="unknown">unknown</option>
            </select>
          </div>

          <div style={{ display: "grid", gap: 4 }}>
            <label htmlFor="event-severity" className="aegis-mono" style={{ fontSize: 11 }}>
              SEVERITY
            </label>
            <select
              id="event-severity"
              className="aegis-select"
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              <option value="all">All severities</option>
              <option value="critical">critical</option>
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
              <option value="info">info</option>
            </select>
          </div>

          {mode === "live" && (
            <div style={{ display: "grid", gap: 4 }}>
              <label htmlFor="event-window" className="aegis-mono" style={{ fontSize: 11 }}>
                TIME RANGE
              </label>
              <select
                id="event-window"
                className="aegis-select"
                value={timeWindow}
                onChange={(e) => setTimeWindow(e.target.value as TimeWindow)}
              >
                <option value="all">All time</option>
                <option value="15m">Last 15m</option>
                <option value="1h">Last 1h</option>
                <option value="24h">Last 24h</option>
                <option value="7d">Last 7d</option>
              </select>
            </div>
          )}

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {mode === "live" ? (
              <>
                <button
                  type="button"
                  className={`aegis-btn ${subTab === "events" ? "aegis-btn-accent" : ""}`}
                  onClick={() => setSubTab("events")}
                >
                  Events ({liveEvents.length})
                </button>
                {canReadQuarantine && (
                  <button
                    type="button"
                    className={`aegis-btn ${subTab === "quarantine" ? "aegis-btn-accent" : ""}`}
                    onClick={() => setSubTab("quarantine")}
                  >
                    Quarantine ({quarantined.length})
                  </button>
                )}
                <button
                  type="button"
                  className="aegis-btn"
                  onClick={() => void fetchLiveEvents(null, false)}
                  disabled={liveLoading}
                >
                  {liveLoading ? "QUERYING..." : "REFRESH"}
                </button>
                {canReplay && (
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-accent"
                    onClick={() => void handleReplayFixtures()}
                    disabled={replayBusy}
                  >
                    {replayBusy ? "INGESTING..." : "REPLAY LAB FIXTURES"}
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`aegis-btn ${viewSim === "normal" ? "aegis-btn-accent" : ""}`}
                  onClick={() => setViewSim("normal")}
                >
                  Data ({demoFiltered.length})
                </button>
                <button
                  type="button"
                  className={`aegis-btn ${viewSim === "loading" ? "aegis-btn-accent" : ""}`}
                  onClick={() => setViewSim("loading")}
                >
                  Loading State
                </button>
                <button
                  type="button"
                  className={`aegis-btn ${viewSim === "error" ? "aegis-btn-accent" : ""}`}
                  onClick={() => setViewSim("error")}
                >
                  Error State
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className="aegis-panel aegis-mono"
          style={{ padding: 10, borderColor: "var(--aegis-accent)", fontSize: 12 }}
        >
          {banner}
        </div>
      )}

      {mode === "live" && subTab === "quarantine" ? (
        quarantineLoading ? (
          <StatePanel
            kind="loading"
            title="Loading quarantined ingestion records"
            description="Inspecting ingestion_outbox records that failed schema validation (FR-03)."
          />
        ) : quarantined.length === 0 ? (
          <StatePanel
            kind="empty"
            title="No quarantined records"
            description="Malformed telemetry records isolated during ingestion appear here without interrupting valid events."
          />
        ) : (
          <div className="aegis-table-wrap">
            <table className="aegis-table" aria-label="Quarantined malformed SIEM records">
              <thead>
                <tr>
                  <th>Outbox ID</th>
                  <th>Channel</th>
                  <th>Source Event ID</th>
                  <th>Validation Error</th>
                  <th>SHA-256</th>
                  <th>Received (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {quarantined.map((qRow) => (
                  <tr key={qRow.outbox_id}>
                    <td className="aegis-mono">#{qRow.outbox_id}</td>
                    <td className="aegis-mono">{qRow.source_channel}</td>
                    <td className="aegis-mono">{qRow.source_event_id}</td>
                    <td className="aegis-mono" style={{ color: "#f87171", fontSize: 11.5 }}>
                      {qRow.last_error}
                    </td>
                    <td className="aegis-mono" style={{ fontSize: 11 }}>
                      {qRow.sha256_hex.slice(0, 16)}…
                    </td>
                    <td className="aegis-mono" style={{ fontSize: 11 }}>
                      {qRow.created_at.replace("T", " ").slice(0, 19)}Z
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (mode === "demo" && viewSim === "loading") || (mode === "live" && liveLoading && liveEvents.length === 0) ? (
        <StatePanel
          kind="loading"
          title="Querying normalized event store"
          description={
            mode === "live"
              ? "Running bounded PostgreSQL SIEM query with cursor pagination (FR-03)."
              : "Demonstrating explicit loading state (UI-01 / FR-05)."
          }
        />
      ) : (mode === "demo" && viewSim === "error") || (mode === "live" && liveError) ? (
        <StatePanel
          kind="error"
          title={mode === "live" ? "SIEM query failed" : "Telemetry backend unreachable (simulated)"}
          description={
            mode === "live"
              ? (liveError ?? "Unable to reach PostgreSQL event store.")
              : "Explicit degraded/error state without hiding failures or inventing placeholder charts."
          }
          action={
            mode === "live" ? (
              <button
                type="button"
                className="aegis-btn aegis-btn-accent"
                onClick={() => void fetchLiveEvents(null, false)}
              >
                Retry Query
              </button>
            ) : (
              <button
                type="button"
                className="aegis-btn aegis-btn-accent"
                onClick={() => setViewSim("normal")}
              >
                Return to Demo Fixtures
              </button>
            )
          }
        />
      ) : activeRows.length === 0 ? (
        <StatePanel
          kind="empty"
          title="No matching events"
          description={
            mode === "live"
              ? "No normalized events matched your active filters in PostgreSQL. Replay synthetic Windows/Linux lab fixtures or enroll a collector agent."
              : "No synthetic fixture records matched the active filters. Clear or broaden your search criteria."
          }
          action={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="aegis-btn"
                onClick={() => {
                  setQuery("");
                  setOutcome("all");
                  setSource("all");
                  setSeverity("all");
                  setTimeWindow("all");
                }}
              >
                Reset Filters
              </button>
              {mode === "live" && canReplay && (
                <button
                  type="button"
                  className="aegis-btn aegis-btn-accent"
                  onClick={() => void handleReplayFixtures()}
                  disabled={replayBusy}
                >
                  Replay Windows/Linux Lab Fixtures
                </button>
              )}
            </div>
          }
        />
      ) : (
        <>
          <div className="aegis-table-wrap">
            <table className="aegis-table" aria-label="Normalized security events">
              <thead>
                <tr>
                  <th scope="col">Observed (UTC)</th>
                  <th scope="col">Severity</th>
                  <th scope="col">Source</th>
                  <th scope="col">Action / Outcome</th>
                  <th scope="col">Host</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Source IP</th>
                  <th scope="col">Contract</th>
                </tr>
              </thead>
              <tbody>
                {activeRows.map((evt, index) => {
                  const validation = validateEventEnvelope(evt);
                  const isSelected = selectedEvent?.event_id === evt.event_id;
                  return (
                    <tr
                      key={evt.event_id}
                      tabIndex={0}
                      data-row-index={index}
                      data-selected={isSelected ? "true" : "false"}
                      aria-selected={isSelected}
                      onClick={() => openInspection(evt, index)}
                      onKeyDown={(e) => handleRowKeyDown(e, index, evt)}
                    >
                      <td className="aegis-mono" style={{ whiteSpace: "nowrap" }}>
                        {evt.observed_at}
                        {evt.clock_skew_flagged && (
                          <span
                            style={{
                              marginLeft: 6,
                              fontSize: 10,
                              color: "#e5e83b"
                            }}
                            title="Clock skew > 5m detected between observed_at and received_at"
                          >
                            [SKEW]
                          </span>
                        )}
                      </td>
                      <td>
                        <SeverityBadge severity={evt.severity ?? "info"} />
                      </td>
                      <td className="aegis-mono">{evt.source}</td>
                      <td className="aegis-mono">
                        {evt.action} [{evt.outcome}]
                      </td>
                      <td className="aegis-mono">{evt.host?.hostname ?? "—"}</td>
                      <td className="aegis-mono">{evt.actor?.user ?? "—"}</td>
                      <td className="aegis-mono">{evt.network?.source_ip ?? "—"}</td>
                      <td className="aegis-mono">
                        {validation.valid ? "v0.1 OK" : `ERR:${validation.field}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {mode === "live" && liveCursor && (
            <div>
              <button
                type="button"
                className="aegis-btn"
                onClick={() => void fetchLiveEvents(liveCursor, true)}
                disabled={liveLoading}
              >
                {liveLoading ? "LOADING MORE..." : "LOAD OLDER EVENTS (CURSOR)"}
              </button>
            </div>
          )}
        </>
      )}

      <div className="aegis-mono" style={{ fontSize: 11, color: "var(--aegis-ink-muted)" }}>
        KEYBOARD: Tab into table · ArrowUp/ArrowDown to move rows (focused row #{focusedIndex + 1}) ·
        Enter/Space to inspect in screen-space drawer.
      </div>

      <ScreenSpaceOverlay
        open={selectedEvent !== null}
        title={
          selectedEvent
            ? `Event Inspection // ${selectedEvent.source_event_id}`
            : "Event Inspection"
        }
        onClose={() => setSelectedEvent(null)}
      >
        {selectedEvent ? (
          <div style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <SeverityBadge severity={selectedEvent.severity ?? "info"} />
              <span className="aegis-nav-badge">
                {selectedEvent.demo_only ? "DEMO_ONLY" : "LIVE TELEMETRY"}
              </span>
              <span className="aegis-nav-badge">SCHEMA v{selectedEvent.schema_version}</span>
              {selectedEvent.clock_skew_flagged && (
                <span className="aegis-nav-badge">CLOCK_SKEW_FLAGGED</span>
              )}
            </div>

            <div className="aegis-panel" style={{ padding: 12, display: "grid", gap: 10 }}>
              <div className="aegis-mono" style={{ fontSize: 11, color: "var(--aegis-ink-muted)" }}>
                RAW EVENT ACCESS CONTROL (SEC-03 / FR-03 / SEC-06)
              </div>

              {mode === "live" ? (
                <>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-accent"
                      onClick={() => void handleFetchRawBytes(selectedEvent)}
                      disabled={rawLoading}
                    >
                      {rawLoading
                        ? "VERIFYING RBAC & LOADING RAW..."
                        : "FETCH RESTRICTED RAW BYTES (AUDITED)"}
                    </button>
                    <span className="aegis-mono" style={{ fontSize: 10.5, color: "var(--aegis-ink-muted)" }}>
                      {canReadRaw
                        ? "events:read_raw granted — access recorded in audit_entries"
                        : "Requires events:read_raw (Investigator / Administrator)"}
                    </span>
                  </div>

                  {rawError && (
                    <div
                      role="alert"
                      className="aegis-mono"
                      style={{
                        padding: 8,
                        border: "1px solid #d94b4b",
                        background: "rgba(217,75,75,0.12)",
                        fontSize: 11.5
                      }}
                    >
                      {rawError}
                    </div>
                  )}

                  {rawDetail && (
                    <div style={{ display: "grid", gap: 6 }}>
                      <div className="aegis-mono" style={{ fontSize: 11, color: "#34d399" }}>
                        SHA-256: {rawDetail.sha256_hex} · HOLD:{" "}
                        {rawDetail.retention_hold ? "YES" : "NO"}
                      </div>
                      <pre
                        className="aegis-mono"
                        style={{
                          margin: 0,
                          padding: 10,
                          background: "var(--aegis-bg-canvas)",
                          border: "1px solid var(--aegis-border-hairline)",
                          overflowX: "auto",
                          fontSize: 11.5,
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-word"
                        }}
                      >
                        {rawDetail.raw_text}
                      </pre>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p style={{ margin: 0, fontSize: 13 }}>
                    Full raw telemetry endpoint (
                    <code>GET /api/v1/events/{selectedEvent.event_id}/raw</code>) fails closed with{" "}
                    <code>401 Unauthorized</code> for anonymous users and requires{" "}
                    <code>events:read_raw</code>. Below is the sanitized synthetic preview stored in
                    the demo fixture.
                  </p>
                  <pre
                    className="aegis-mono"
                    style={{
                      margin: 0,
                      padding: 10,
                      background: "var(--aegis-bg-canvas)",
                      border: "1px solid var(--aegis-border-hairline)",
                      overflowX: "auto",
                      fontSize: 12,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word"
                    }}
                  >
                    {selectedEvent.raw_preview ?? "No raw preview available"}
                  </pre>
                </>
              )}
            </div>

            <div>
              <div
                className="aegis-mono"
                style={{ fontSize: 11, color: "var(--aegis-ink-muted)", marginBottom: 6 }}
              >
                NORMALIZED EVENT ENVELOPE (ESCAPED TEXT)
              </div>
              <pre
                className="aegis-mono"
                style={{
                  margin: 0,
                  padding: 12,
                  background: "var(--aegis-bg-canvas)",
                  border: "1px solid var(--aegis-border-hairline)",
                  overflowX: "auto",
                  fontSize: 12
                }}
              >
                {JSON.stringify(selectedEvent, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </ScreenSpaceOverlay>
    </FlatWorkspace>
  );
}
