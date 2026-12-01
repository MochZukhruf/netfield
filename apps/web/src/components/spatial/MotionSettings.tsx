"use client";

import type { SpatialMode } from "./InputArbiter";
import { useSpatialInput } from "./SpatialProvider";

const MODES: { id: SpatialMode; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "cursor", label: "Cursor" },
  { id: "gyro", label: "Gyro" },
  { id: "off", label: "Flat / Off" }
];

export function MotionSettings() {
  const { snapshot, setMode, setMaxAngle, enableGyroFromUserGesture, recalibrateGyro } = useSpatialInput();

  return (
    <section className="aegis-panel" aria-label="Spatial motion settings">
      <div className="aegis-panel-header">
        <h2 className="aegis-panel-title">Spatial Motion Engine (UI-02..UI-09 / UI-13)</h2>
        <span className="aegis-nav-badge">LOCAL ONLY</span>
      </div>

      <div className="aegis-panel-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {snapshot.reducedMotion ? (
          <div role="status" className="aegis-mono" style={{ fontSize: 12, color: "var(--aegis-status-warn)" }}>
            prefers-reduced-motion is enabled on this OS — spatial motion defaults to Flat / Off.
          </div>
        ) : null}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <span className="aegis-mono" style={{ fontSize: 12, color: "var(--aegis-ink-muted)" }}>
            MODE:
          </span>
          {MODES.map((m) => {
            const active = snapshot.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={`aegis-btn ${active ? "aegis-btn-accent" : ""}`}
                aria-pressed={active}
                onClick={() => setMode(m.id)}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
          <label htmlFor="aegis-max-angle" className="aegis-mono" style={{ fontSize: 12 }}>
            MAX TILT AMPLITUDE: {snapshot.maxAngleDeg}° (hard cap 8°)
          </label>
          <input
            id="aegis-max-angle"
            type="range"
            min={1}
            max={8}
            step={1}
            value={snapshot.maxAngleDeg}
            onChange={(e) => setMaxAngle(Number(e.target.value))}
          />
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            className="aegis-btn aegis-btn-accent"
            onClick={() => {
              void enableGyroFromUserGesture();
            }}
          >
            Enable Hardware Gyro
          </button>
          <button
            type="button"
            className="aegis-btn"
            onClick={() => {
              recalibrateGyro();
            }}
          >
            Recalibrate Neutral Pose
          </button>
        </div>

        <div
          className="aegis-mono"
          style={{
            fontSize: 12,
            padding: "10px 12px",
            background: "var(--aegis-bg-subtle)",
            border: "1px solid var(--aegis-border-hairline)",
            display: "grid",
            gap: 4
          }}
        >
          <div>ACTIVE INPUT: {snapshot.activeSource.toUpperCase()}</div>
          <div>GYRO STATUS: {snapshot.orientationStatus.toUpperCase()} — {snapshot.orientationDetail}</div>
          <div>PRIVACY (UI-13): Sensor & pointer coordinates stay strictly in browser memory; never transmitted or logged.</div>
          <div>HARDWARE GATE (AEG-005): Physical iPad Safari / PWA verification over HTTPS is PENDING HARDWARE TEST.</div>
        </div>
      </div>
    </section>
  );
}
