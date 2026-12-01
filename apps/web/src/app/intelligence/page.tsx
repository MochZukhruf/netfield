import Link from "next/link";
import { StatePanel } from "@/components/security/StatePanel";

export default function IntelligencePage() {
  return (
    <StatePanel
      kind="empty"
      title="Threat Intelligence & IOCs — Scheduled for M7 (P1 / FR-12)"
      description="IOC import, confidence scoring, provenance tracking, expiry enforcement, and hash/IP/domain matching arrive in Milestone M7."
      action={<Link href="/overview" className="aegis-btn aegis-btn-accent">Return to Watch HUD</Link>}
    />
  );
}
