import Link from "next/link";
import { StatePanel } from "@/components/security/StatePanel";

export default function InvestigationsPage() {
  return (
    <StatePanel
      kind="empty"
      title="Investigations & Threat Hunting — Scheduled for M6 (P1 / FR-13)"
      description="Saved hunting queries, Cytoscape.js entity relationship graph, and process -> endpoint -> connection pivots arrive in Milestone M6."
      action={<Link href="/overview" className="aegis-btn aegis-btn-accent">Return to Watch HUD</Link>}
    />
  );
}
