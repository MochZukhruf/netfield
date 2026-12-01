import { MotionSettings } from "@/components/spatial/MotionSettings";
import { FlatWorkspace } from "@/components/spatial/FlatWorkspace";

export default function SettingsPage() {
  return (
    <FlatWorkspace ariaLabel="Platform and motion settings">
      <MotionSettings />
      <section className="aegis-panel" aria-label="Security baseline status">
        <div className="aegis-panel-header">
          <h2 className="aegis-panel-title">Security &amp; Milestone Status (M0)</h2>
          <span className="aegis-nav-badge">SEC-01..06</span>
        </div>
        <div className="aegis-panel-body aegis-mono" style={{ fontSize: 12, display: "grid", gap: 6 }}>
          <div>RBAC &amp; SESSIONS: Scheduled for M2 Core Platform (raw endpoints currently fail closed 401)</div>
          <div>AGENT mTLS ENROLLMENT: Scheduled for M3 SIEM Pipeline (one-time token over TLS)</div>
          <div>POSTGRES EXPOSURE: Loopback-only 127.0.0.1:5432 in deploy/compose/docker-compose.yml</div>
          <div>MOTION PRIVACY (UI-13): Local-only processing; zero sensor coordinates leave this device</div>
        </div>
      </section>
    </FlatWorkspace>
  );
}
