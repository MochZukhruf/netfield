"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthGatePanel } from "@/components/security/AuthGatePanel";
import { useAuth } from "@/components/security/AuthProvider";
import { StatePanel } from "@/components/security/StatePanel";
import { FlatWorkspace } from "@/components/spatial/FlatWorkspace";
import { ScreenSpaceOverlay } from "@/components/spatial/ScreenSpaceOverlay";

interface AssetIdentifier {
  id_type: string;
  id_value: string;
  observed_at: string;
}

interface SoftwareSnapshot {
  id: string;
  collected_at: string;
  package_count: number;
  packages: Array<{ name: string; version?: string }>;
}

interface AssetRecord {
  id: string;
  hostname: string;
  os_family: string;
  os_version: string;
  status: string;
  effective_status: "online" | "stale" | "offline" | "unknown";
  first_seen_at: string;
  last_seen_at: string;
  effective_last_seen_at: string;
  metadata: Record<string, unknown>;
  identifiers: AssetIdentifier[];
  latest_software_snapshot: SoftwareSnapshot | null;
  agents: Array<{
    id: string;
    agent_version: string;
    status: string;
    last_heartbeat_at: string | null;
    spool_depth: number;
  }>;
}

interface AgentRecord {
  id: string;
  asset_id: string;
  hostname: string;
  os_family: string;
  os_version: string;
  agent_version: string;
  status: string;
  heartbeat_freshness: string;
  last_heartbeat_at: string | null;
  spool_depth: number;
  enrolled_at: string;
  credential?: {
    cert_fingerprint: string;
    issued_at: string;
    expires_at: string;
    revoked_at: string | null;
    revocation_reason: string | null;
  } | null;
}

interface AssetsSummary {
  total: number;
  online: number;
  stale: number;
  offline: number;
  unknown: number;
}

function freshnessColor(status: string): string {
  switch (status) {
    case "online":
    case "active":
      return "#34d399";
    case "stale":
      return "#e5e83b";
    case "offline":
    case "revoked":
      return "#f87171";
    default:
      return "var(--aegis-ink-muted)";
  }
}

export function AssetsWorkspace() {
  const { user, loading: authLoading, hasPermission } = useAuth();
  const [activeTab, setActiveTab] = useState<"assets" | "agents">("assets");
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [summary, setSummary] = useState<AssetsSummary>({
    total: 0,
    online: 0,
    stale: 0,
    offline: 0,
    unknown: 0
  });
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedAsset, setSelectedAsset] = useState<AssetRecord | null>(null);

  // Register / Upsert lab asset modal
  const [registerOpen, setRegisterOpen] = useState(false);
  const [formHostname, setFormHostname] = useState("");
  const [formOsFamily, setFormOsFamily] = useState("windows");
  const [formOsVersion, setFormOsVersion] = useState("Windows 11 Pro 24H2");
  const [formIdType, setFormIdType] = useState("machine_id");
  const [formIdValue, setFormIdValue] = useState("");
  const [formPackages, setFormPackages] = useState("sysmon@15.15\naegis-agent@0.2.0");
  const [formBusy, setFormBusy] = useState(false);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // Inline rename modal
  const [renameTarget, setRenameTarget] = useState<AssetRecord | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // Agent revocation modal
  const [revokeTarget, setRevokeTarget] = useState<AgentRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState("Lab credential rotation");

  const canRead = hasPermission("assets:read");
  const canWrite = hasPermission("assets:write");
  const canEnroll = hasPermission("agents:enroll");

  const loadData = useCallback(async () => {
    if (!user || !canRead) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);

      const [assetsRes, agentsRes] = await Promise.all([
        fetch(`/api/v1/assets?${params.toString()}`, {
          credentials: "same-origin",
          cache: "no-store"
        }),
        fetch("/api/v1/agents", {
          credentials: "same-origin",
          cache: "no-store"
        })
      ]);

      if (!assetsRes.ok || !agentsRes.ok) {
        const failed = !assetsRes.ok ? assetsRes : agentsRes;
        const body = (await failed.json().catch(() => ({}))) as { error?: { message?: string } };
        setError(body.error?.message ?? `Failed to load inventory (${failed.status})`);
        return;
      }

      const assetsBody = (await assetsRes.json()) as {
        summary: AssetsSummary;
        items: AssetRecord[];
      };
      const agentsBody = (await agentsRes.json()) as {
        items: AgentRecord[];
      };

      setAssets(assetsBody.items ?? []);
      setSummary(
        assetsBody.summary ?? { total: 0, online: 0, stale: 0, offline: 0, unknown: 0 }
      );
      setAgents(agentsBody.items ?? []);
    } catch {
      setError("Network error while loading asset and agent inventory");
    } finally {
      setLoading(false);
    }
  }, [user, canRead, search, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRegisterAsset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormBusy(true);
    setActionBanner(null);
    try {
      const packages = formPackages
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [name, version] = line.split("@");
          return { name: name.trim(), version: (version ?? "unknown").trim() };
        });

      const res = await fetch("/api/v1/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          hostname: formHostname,
          os_family: formOsFamily,
          os_version: formOsVersion,
          identifier_type: formIdType,
          identifier_value: formIdValue,
          packages
        })
      });

      const body = (await res.json()) as {
        asset_id?: string;
        created?: boolean;
        hostname_changed?: boolean;
        previous_hostname?: string;
        error?: { message?: string };
      };

      if (!res.ok) {
        setActionBanner(`Error: ${body.error?.message ?? res.status}`);
        return;
      }

      setRegisterOpen(false);
      setFormHostname("");
      setFormIdValue("");
      setActionBanner(
        body.created
          ? `Registered new asset ${body.asset_id?.slice(0, 8)}…`
          : body.hostname_changed
            ? `Updated existing asset ${body.asset_id?.slice(0, 8)}… in place (renamed from ${body.previous_hostname} — no duplicate created)`
            : `Updated existing asset ${body.asset_id?.slice(0, 8)}…`
      );
      await loadData();
    } finally {
      setFormBusy(false);
    }
  };

  const handleRenameSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!renameTarget) return;
    setFormBusy(true);
    setActionBanner(null);
    try {
      const res = await fetch(`/api/v1/assets/${renameTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ hostname: renameValue })
      });
      const body = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setActionBanner(`Rename error: ${body.error?.message ?? res.status}`);
        return;
      }
      setActionBanner(
        `Renamed asset ${renameTarget.id.slice(0, 8)}… to ${renameValue.trim()} (stable asset_id preserved & audited).`
      );
      setRenameTarget(null);
      await loadData();
    } finally {
      setFormBusy(false);
    }
  };

  const handleRevokeAgent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!revokeTarget) return;
    setFormBusy(true);
    setActionBanner(null);
    try {
      const res = await fetch(`/api/v1/agents/${revokeTarget.id}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ reason: revokeReason })
      });
      const body = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setActionBanner(`Revocation error: ${body.error?.message ?? res.status}`);
        return;
      }
      setActionBanner(`Revoked agent ${revokeTarget.id.slice(0, 8)}… and invalidated active credentials.`);
      setRevokeTarget(null);
      await loadData();
    } finally {
      setFormBusy(false);
    }
  };

  if (authLoading) {
    return (
      <StatePanel
        kind="loading"
        title="Verifying operator session"
        description="Checking server-side authentication before querying live asset inventory."
      />
    );
  }

  if (!user) {
    return <AuthGatePanel mode="unauthenticated" workspaceTitle="Asset Inventory & Agent Roster" />;
  }

  if (!canRead) {
    return (
      <AuthGatePanel
        mode="forbidden"
        workspaceTitle="Asset Inventory & Agent Roster"
        requiredPermission="assets:read"
      />
    );
  }

  return (
    <FlatWorkspace ariaLabel="AEGIS asset inventory and enrolled agents">
      <div className="aegis-panel">
        <div className="aegis-panel-header">
          <h1 className="aegis-panel-title">Asset Roster &amp; Agent Registry (FR-08 / M2 Live)</h1>
          <span className="aegis-nav-badge">
            {summary.online} ONLINE · {summary.stale} STALE · {summary.offline} OFFLINE
          </span>
        </div>

        <div
          className="aegis-panel-body"
          style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}
        >
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className={`aegis-btn ${activeTab === "assets" ? "aegis-btn-accent" : ""}`}
              onClick={() => setActiveTab("assets")}
            >
              Assets ({summary.total})
            </button>
            <button
              type="button"
              className={`aegis-btn ${activeTab === "agents" ? "aegis-btn-accent" : ""}`}
              onClick={() => setActiveTab("agents")}
            >
              Enrolled Agents ({agents.length})
            </button>
          </div>

          {activeTab === "assets" && (
            <>
              <div style={{ display: "grid", gap: 4, flex: "1 1 220px" }}>
                <label htmlFor="asset-search" className="aegis-mono" style={{ fontSize: 11 }}>
                  FILTER (HOSTNAME / OS / IDENTIFIER)
                </label>
                <input
                  id="asset-search"
                  type="search"
                  className="aegis-input"
                  placeholder="e.g. win-lab-01, machine_id..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div style={{ display: "grid", gap: 4 }}>
                <label htmlFor="asset-status" className="aegis-mono" style={{ fontSize: 11 }}>
                  FRESHNESS
                </label>
                <select
                  id="asset-status"
                  className="aegis-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All states</option>
                  <option value="online">online (&lt;=2m)</option>
                  <option value="stale">stale (&lt;=15m)</option>
                  <option value="offline">offline (&gt;15m)</option>
                  <option value="unknown">unknown</option>
                </select>
              </div>
            </>
          )}

          <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
            <button type="button" className="aegis-btn" onClick={() => void loadData()} disabled={loading}>
              {loading ? "SYNCING..." : "REFRESH"}
            </button>
            {canWrite && (
              <button
                type="button"
                className="aegis-btn aegis-btn-accent"
                onClick={() => setRegisterOpen(true)}
              >
                + REGISTER / UPDATE ASSET
              </button>
            )}
          </div>
        </div>
      </div>

      {actionBanner && (
        <div
          role="status"
          className="aegis-panel aegis-mono"
          style={{ padding: 10, borderColor: "var(--aegis-accent)", fontSize: 12 }}
        >
          {actionBanner}
        </div>
      )}

      {error ? (
        <StatePanel kind="error" title="Inventory query failed" description={error} />
      ) : activeTab === "assets" ? (
        assets.length === 0 && !loading ? (
          <StatePanel
            kind="empty"
            title="No managed assets registered yet"
            description={
              canWrite
                ? "Register a lab endpoint above or issue a one-time agent enrollment token in Settings to populate the roster."
                : "No endpoints have enrolled yet. Administrators can register lab assets or issue enrollment tokens."
            }
          />
        ) : (
          <div className="aegis-panel">
            <div style={{ overflowX: "auto" }}>
              <table className="aegis-table" aria-label="Managed asset inventory">
                <thead>
                  <tr>
                    <th>Freshness</th>
                    <th>Hostname</th>
                    <th>Asset ID</th>
                    <th>OS</th>
                    <th>Stable Identifiers</th>
                    <th>Software</th>
                    <th>Last Seen (UTC)</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((asset) => (
                    <tr key={asset.id}>
                      <td>
                        <span
                          className="aegis-mono"
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: freshnessColor(asset.effective_status)
                          }}
                        >
                          ● {asset.effective_status.toUpperCase()}
                        </span>
                      </td>
                      <td className="aegis-mono" style={{ fontWeight: 700 }}>
                        {asset.hostname}
                        {typeof asset.metadata?.previous_hostname === "string" && (
                          <div style={{ fontSize: 10, color: "var(--aegis-ink-muted)" }}>
                            prev: {asset.metadata.previous_hostname}
                          </div>
                        )}
                      </td>
                      <td className="aegis-mono" style={{ fontSize: 11 }}>
                        {asset.id.slice(0, 8)}…
                      </td>
                      <td className="aegis-mono" style={{ fontSize: 11.5 }}>
                        {asset.os_family} {asset.os_version}
                      </td>
                      <td className="aegis-mono" style={{ fontSize: 11 }}>
                        {asset.identifiers.length > 0
                          ? asset.identifiers.map((i) => `${i.id_type}:${i.id_value}`).join(", ")
                          : "—"}
                      </td>
                      <td className="aegis-mono" style={{ fontSize: 11 }}>
                        {asset.latest_software_snapshot
                          ? `${asset.latest_software_snapshot.package_count} pkgs`
                          : "none"}
                      </td>
                      <td className="aegis-mono" style={{ fontSize: 11 }}>
                        {asset.effective_last_seen_at.replace("T", " ").slice(0, 19)}Z
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            className="aegis-btn"
                            onClick={() => setSelectedAsset(asset)}
                          >
                            Inspect
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              className="aegis-btn"
                              onClick={() => {
                                setRenameTarget(asset);
                                setRenameValue(asset.hostname);
                              }}
                            >
                              Rename
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : agents.length === 0 && !loading ? (
        <StatePanel
          kind="empty"
          title="No enrolled endpoint agents yet"
          description="Issue a one-time enrollment token in Settings (US-01) and redeem it via POST /api/v1/agents/enroll."
        />
      ) : (
        <div className="aegis-panel">
          <div style={{ overflowX: "auto" }}>
            <table className="aegis-table" aria-label="Enrolled endpoint agents">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Host</th>
                  <th>Agent ID</th>
                  <th>Version</th>
                  <th>Spool</th>
                  <th>Last Heartbeat (UTC)</th>
                  {canEnroll && <th>Credential</th>}
                  {canEnroll && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {agents.map((agent) => (
                  <tr key={agent.id}>
                    <td>
                      <span
                        className="aegis-mono"
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: freshnessColor(agent.heartbeat_freshness)
                        }}
                      >
                        ● {agent.heartbeat_freshness.toUpperCase()}
                      </span>
                    </td>
                    <td className="aegis-mono" style={{ fontWeight: 700 }}>
                      {agent.hostname}
                    </td>
                    <td className="aegis-mono" style={{ fontSize: 11 }}>
                      {agent.id.slice(0, 8)}…
                    </td>
                    <td className="aegis-mono" style={{ fontSize: 11 }}>
                      {agent.agent_version}
                    </td>
                    <td className="aegis-mono" style={{ fontSize: 11 }}>
                      {agent.spool_depth}
                    </td>
                    <td className="aegis-mono" style={{ fontSize: 11 }}>
                      {agent.last_heartbeat_at
                        ? `${agent.last_heartbeat_at.replace("T", " ").slice(0, 19)}Z`
                        : "never"}
                    </td>
                    {canEnroll && (
                      <td className="aegis-mono" style={{ fontSize: 10.5 }}>
                        {agent.credential
                          ? agent.credential.revoked_at
                            ? `REVOKED (${agent.credential.revocation_reason ?? "policy"})`
                            : `${agent.credential.cert_fingerprint.slice(0, 20)}…`
                          : "—"}
                      </td>
                    )}
                    {canEnroll && (
                      <td>
                        {agent.status !== "revoked" ? (
                          <button
                            type="button"
                            className="aegis-btn"
                            onClick={() => {
                              setRevokeTarget(agent);
                              setRevokeReason("Operator-initiated credential revocation");
                            }}
                          >
                            Revoke
                          </button>
                        ) : (
                          <span className="aegis-mono" style={{ fontSize: 11, color: "#f87171" }}>
                            REVOKED
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inspect Asset & Software Snapshot Drawer */}
      <ScreenSpaceOverlay
        open={selectedAsset !== null}
        title={selectedAsset ? `Asset Detail — ${selectedAsset.hostname}` : "Asset Detail"}
        onClose={() => setSelectedAsset(null)}
      >
        {selectedAsset && (
          <div style={{ display: "grid", gap: 12 }} className="aegis-mono">
            <div style={{ fontSize: 12, display: "grid", gap: 4 }}>
              <div>STABLE ASSET ID: {selectedAsset.id}</div>
              <div>
                OS: {selectedAsset.os_family} {selectedAsset.os_version}
              </div>
              <div>EFFECTIVE FRESHNESS: {selectedAsset.effective_status.toUpperCase()}</div>
              <div>FIRST SEEN: {selectedAsset.first_seen_at}</div>
              <div>LAST SEEN: {selectedAsset.effective_last_seen_at}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>STABLE IDENTIFIERS</div>
              {selectedAsset.identifiers.map((id) => (
                <div key={`${id.id_type}:${id.id_value}`} style={{ fontSize: 11.5 }}>
                  {id.id_type}: {id.id_value}
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>
                LATEST SOFTWARE SNAPSHOT (FR-08)
              </div>
              {selectedAsset.latest_software_snapshot ? (
                <div style={{ display: "grid", gap: 4 }}>
                  <div style={{ fontSize: 11, color: "var(--aegis-ink-muted)" }}>
                    Collected: {selectedAsset.latest_software_snapshot.collected_at} (
                    {selectedAsset.latest_software_snapshot.package_count} packages)
                  </div>
                  <div style={{ maxHeight: 220, overflowY: "auto", display: "grid", gap: 2 }}>
                    {selectedAsset.latest_software_snapshot.packages.map((pkg, idx) => (
                      <div key={`${pkg.name}-${idx}`} style={{ fontSize: 11.5 }}>
                        • {pkg.name} — {pkg.version ?? "unknown"}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 11.5, color: "var(--aegis-ink-muted)" }}>
                  No software snapshot uploaded yet.
                </div>
              )}
            </div>
          </div>
        )}
      </ScreenSpaceOverlay>

      {/* Register / Update Lab Asset Modal */}
      <ScreenSpaceOverlay
        open={registerOpen}
        title="Register or Update Lab Asset (Stable Identity)"
        onClose={() => setRegisterOpen(false)}
      >
        <form onSubmit={handleRegisterAsset} style={{ display: "grid", gap: 10 }}>
          <p style={{ margin: 0, fontSize: 12, color: "var(--aegis-ink-muted)" }}>
            Matching an existing stable identifier updates the asset in place (even if hostname
            changed) without creating a duplicate asset ID (FR-08).
          </p>
          <div style={{ display: "grid", gap: 4 }}>
            <label htmlFor="reg-host" className="aegis-mono" style={{ fontSize: 11 }}>
              HOSTNAME
            </label>
            <input
              id="reg-host"
              required
              className="aegis-input"
              placeholder="win-lab-01"
              value={formHostname}
              onChange={(e) => setFormHostname(e.target.value)}
            />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div style={{ display: "grid", gap: 4 }}>
              <label htmlFor="reg-os" className="aegis-mono" style={{ fontSize: 11 }}>
                OS FAMILY
              </label>
              <select
                id="reg-os"
                className="aegis-select"
                value={formOsFamily}
                onChange={(e) => setFormOsFamily(e.target.value)}
              >
                <option value="windows">windows</option>
                <option value="linux">linux</option>
                <option value="macos">macos</option>
                <option value="other">other</option>
              </select>
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <label htmlFor="reg-osver" className="aegis-mono" style={{ fontSize: 11 }}>
                OS VERSION
              </label>
              <input
                id="reg-osver"
                className="aegis-input"
                value={formOsVersion}
                onChange={(e) => setFormOsVersion(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 8 }}>
            <div style={{ display: "grid", gap: 4 }}>
              <label htmlFor="reg-idtype" className="aegis-mono" style={{ fontSize: 11 }}>
                ID TYPE
              </label>
              <select
                id="reg-idtype"
                className="aegis-select"
                value={formIdType}
                onChange={(e) => setFormIdType(e.target.value)}
              >
                <option value="machine_id">machine_id</option>
                <option value="serial">serial</option>
                <option value="mac">mac</option>
                <option value="bios_uuid">bios_uuid</option>
              </select>
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <label htmlFor="reg-idval" className="aegis-mono" style={{ fontSize: 11 }}>
                STABLE IDENTIFIER VALUE
              </label>
              <input
                id="reg-idval"
                required
                className="aegis-input"
                placeholder="lab-win11-guid-001"
                value={formIdValue}
                onChange={(e) => setFormIdValue(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <label htmlFor="reg-pkgs" className="aegis-mono" style={{ fontSize: 11 }}>
              SOFTWARE SNAPSHOT (OPTIONAL, name@version PER LINE)
            </label>
            <textarea
              id="reg-pkgs"
              rows={3}
              className="aegis-input aegis-mono"
              value={formPackages}
              onChange={(e) => setFormPackages(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="aegis-btn aegis-btn-accent" disabled={formBusy}>
              {formBusy ? "SAVING..." : "SAVE ASSET RECORD"}
            </button>
            <button type="button" className="aegis-btn" onClick={() => setRegisterOpen(false)}>
              CANCEL
            </button>
          </div>
        </form>
      </ScreenSpaceOverlay>

      {/* Rename Hostname Modal */}
      <ScreenSpaceOverlay
        open={renameTarget !== null}
        title={renameTarget ? `Rename Asset (${renameTarget.id.slice(0, 8)}…)` : "Rename Asset"}
        onClose={() => setRenameTarget(null)}
      >
        <form onSubmit={handleRenameSubmit} style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "grid", gap: 4 }}>
            <label htmlFor="rename-host" className="aegis-mono" style={{ fontSize: 11 }}>
              NEW HOSTNAME (PRESERVES STABLE ASSET UUID)
            </label>
            <input
              id="rename-host"
              required
              className="aegis-input"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="aegis-btn aegis-btn-accent" disabled={formBusy}>
              {formBusy ? "UPDATING..." : "APPLY RENAME"}
            </button>
            <button type="button" className="aegis-btn" onClick={() => setRenameTarget(null)}>
              CANCEL
            </button>
          </div>
        </form>
      </ScreenSpaceOverlay>

      {/* Revoke Agent Credential Modal */}
      <ScreenSpaceOverlay
        open={revokeTarget !== null}
        title={revokeTarget ? `Revoke Agent — ${revokeTarget.hostname}` : "Revoke Agent"}
        onClose={() => setRevokeTarget(null)}
      >
        <form onSubmit={handleRevokeAgent} style={{ display: "grid", gap: 10 }}>
          <p style={{ margin: 0, fontSize: 12, color: "var(--aegis-ink-muted)" }}>
            Server-side credential revocation marks agent <code>{revokeTarget?.id}</code> as{" "}
            <strong>revoked</strong> and logs the rationale into <code>audit_entries</code>.
          </p>
          <div style={{ display: "grid", gap: 4 }}>
            <label htmlFor="revoke-reason" className="aegis-mono" style={{ fontSize: 11 }}>
              REVOCATION REASON (REQUIRED)
            </label>
            <input
              id="revoke-reason"
              required
              minLength={4}
              className="aegis-input"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="aegis-btn aegis-btn-accent" disabled={formBusy}>
              {formBusy ? "REVOKING..." : "CONFIRM REVOCATION"}
            </button>
            <button type="button" className="aegis-btn" onClick={() => setRevokeTarget(null)}>
              CANCEL
            </button>
          </div>
        </form>
      </ScreenSpaceOverlay>
    </FlatWorkspace>
  );
}
