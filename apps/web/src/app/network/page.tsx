import Link from "next/link";
import { StatePanel } from "@/components/security/StatePanel";

export default function NetworkPage() {
  return (
    <StatePanel
      kind="empty"
      title="Tactical Network (NDR) — Scheduled for M6 (P1 / FR-10)"
      description="Suricata EVE JSON ingestion, Zeek flow/DNS telemetry, sensor provenance, and interactive network topology arrive in Milestone M6."
      action={<Link href="/overview" className="aegis-btn aegis-btn-accent">Return to Watch HUD</Link>}
    />
  );
}
