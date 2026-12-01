"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { SeverityBadge } from "@/components/security/SeverityBadge";
import { StatePanel } from "@/components/security/StatePanel";
import { FlatWorkspace } from "@/components/spatial/FlatWorkspace";
import { ScreenSpaceOverlay } from "@/components/spatial/ScreenSpaceOverlay";
import { getDemoFixtureBundle, validateEventEnvelope, type EventEnvelope } from "@/lib/eventSchema";

type ViewSimulation = "normal" | "loading" | "error";

export function EventLogWorkspace() {
  const bundle = useMemo(() => getDemoFixtureBundle(), []);
  const [query, setQuery] = useState("");
  const [outcome, setOutcome] = useState<string>("all");
  const [source, setSource] = useState<string>("all");
  const [viewSim, setViewSim] = useState<ViewSimulation>("normal");
  const [selectedEvent, setSelectedEvent] = useState<EventEnvelope | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  const sources = useMemo(
    () => Array.from(new Set(bundle.events.map((e) => e.source))).sort(),
    [bundle.events]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bundle.events.filter((evt) => {
      if (outcome !== "all" && evt.outcome !== outcome) return false;
      if (source !== "all" && evt.source !== source) return false;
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
  }, [bundle.events, outcome, source, query]);

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, index: number, item: EventEnvelope) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = Math.min(filtered.length - 1, index + 1);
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
      setFocusedIndex(index);
      setSelectedEvent(item);
    }
  };

  return (
    <FlatWorkspace ariaLabel="Flat SIEM technical event log">
      <div className="aegis-panel">
        <div className="aegis-panel-header">
          <h1 className="aegis-panel-title">Technical Event Log — Flat Analyst Mode (UI-08 / AEG-006)</h1>
          <span className="aegis-nav-badge">DEMO_ONLY=TRUE</span>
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

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              className={`aegis-btn ${viewSim === "normal" ? "aegis-btn-accent" : ""}`}
              onClick={() => setViewSim("normal")}
            >
              Data ({filtered.length})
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
          </div>
        </div>
      </div>

      {viewSim === "loading" ? (
        <StatePanel
          kind="loading"
          title="Querying normalized event store"
          description="Demonstrating explicit loading state (UI-01 / FR-05). Real PostgreSQL bounded queries arrive in M3."
        />
      ) : viewSim === "error" ? (
        <StatePanel
          kind="error"
          title="Telemetry backend unreachable (simulated)"
          description="Explicit degraded/error state without hiding failures or inventing placeholder charts."
          action={
            <button type="button" className="aegis-btn aegis-btn-accent" onClick={() => setViewSim("normal")}>
              Return to Demo Fixtures
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <StatePanel
          kind="empty"
          title="No matching events"
          description="No synthetic fixture records matched the active filters. Clear or broaden your search criteria."
          action={
            <button
              type="button"
              className="aegis-btn"
              onClick={() => {
                setQuery("");
                setOutcome("all");
                setSource("all");
              }}
            >
              Reset Filters
            </button>
          }
        />
      ) : (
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
              {filtered.map((evt, index) => {
                const validation = validateEventEnvelope(evt);
                const isSelected = selectedEvent?.event_id === evt.event_id;
                return (
                  <tr
                    key={evt.event_id}
                    tabIndex={0}
                    data-row-index={index}
                    data-selected={isSelected ? "true" : "false"}
                    aria-selected={isSelected}
                    onClick={() => {
                      setFocusedIndex(index);
                      setSelectedEvent(evt);
                    }}
                    onKeyDown={(e) => handleRowKeyDown(e, index, evt)}
                  >
                    <td className="aegis-mono" style={{ whiteSpace: "nowrap" }}>
                      {evt.observed_at}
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
      )}

      <div className="aegis-mono" style={{ fontSize: 11, color: "var(--aegis-ink-muted)" }}>
        KEYBOARD: Tab into table · ArrowUp/ArrowDown to move rows (focused row #{focusedIndex + 1}) · Enter/Space to inspect in screen-space drawer.
      </div>

      <ScreenSpaceOverlay
        open={selectedEvent !== null}
        title={selectedEvent ? `Event Inspection // ${selectedEvent.source_event_id}` : "Event Inspection"}
        onClose={() => setSelectedEvent(null)}
      >
        {selectedEvent ? (
          <div style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <SeverityBadge severity={selectedEvent.severity ?? "info"} />
              <span className="aegis-nav-badge">DEMO_ONLY</span>
              <span className="aegis-nav-badge">SCHEMA v{selectedEvent.schema_version}</span>
            </div>

            <div className="aegis-panel" style={{ padding: 12 }}>
              <div className="aegis-mono" style={{ fontSize: 11, color: "var(--aegis-ink-muted)", marginBottom: 6 }}>
                RAW EVENT ACCESS CONTROL (SEC-03 / FR-03)
              </div>
              <p style={{ margin: 0, fontSize: 13 }}>
                Full raw telemetry endpoint (<code>GET /api/v1/events/{selectedEvent.event_id}/raw</code>) fails closed
                with <code>401 Unauthorized</code> until M2 RBAC &amp; session auth is enabled. Below is the sanitized synthetic
                preview stored in the demo fixture.
              </p>
              <pre
                className="aegis-mono"
                style={{
                  marginTop: 10,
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
            </div>

            <div>
              <div className="aegis-mono" style={{ fontSize: 11, color: "var(--aegis-ink-muted)", marginBottom: 6 }}>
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
