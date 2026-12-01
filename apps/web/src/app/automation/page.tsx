import Link from "next/link";
import { StatePanel } from "@/components/security/StatePanel";

export default function AutomationPage() {
  return (
    <StatePanel
      kind="empty"
      title="Automation & SOAR Playbooks — Scheduled for M8 (P1 / FR-15)"
      description="Versioned playbooks, dry-run validation, explicit response:approve permission gate, allowlisted actions, and rollback arrive in Milestone M8. Response actions remain disabled by default (SEC-09)."
      action={<Link href="/overview" className="aegis-btn aegis-btn-accent">Return to Watch HUD</Link>}
    />
  );
}
