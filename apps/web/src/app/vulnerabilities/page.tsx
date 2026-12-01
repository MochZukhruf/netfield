import Link from "next/link";
import { StatePanel } from "@/components/security/StatePanel";

export default function VulnerabilitiesPage() {
  return (
    <StatePanel
      kind="empty"
      title="Vulnerability Management — Scheduled for M9 (P2 / FR-16)"
      description="Trivy and authorized scanner ingestion, CVE/CVSS scoring, affected asset linkage, and remediation tracking arrive in Milestone M9."
      action={<Link href="/overview" className="aegis-btn aegis-btn-accent">Return to Watch HUD</Link>}
    />
  );
}
