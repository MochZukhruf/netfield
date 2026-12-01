import Link from "next/link";
import { StatePanel } from "@/components/security/StatePanel";

export default function EvidencePage() {
  return (
    <StatePanel
      kind="empty"
      title="Evidence Vault & DFIR Custody — Scheduled for M7 (P1 / FR-14)"
      description="Artifact intake, SHA-256 tamper verification, custody ledger, forensic timeline, and signed export manifests arrive in Milestone M7."
      action={<Link href="/overview" className="aegis-btn aegis-btn-accent">Return to Watch HUD</Link>}
    />
  );
}
