import { StatePanel } from "@/components/security/StatePanel";

export default function AssetsPage() {
  return (
    <StatePanel
      kind="empty"
      title="Assets & Agents Roster — Scheduled for M2 / M3"
      description="Stable asset identities, one-time-token mTLS agent enrollment, heartbeat freshness, and software inventory snapshots arrive in Milestones M2 and M3."
    />
  );
}
