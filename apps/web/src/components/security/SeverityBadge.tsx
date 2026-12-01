import type { EventSeverity } from "@/lib/eventSchema";

const SEVERITY_META: Record<EventSeverity, { label: string; symbol: string }> = {
  critical: { label: "CRITICAL", symbol: "▲" },
  high: { label: "HIGH", symbol: "◆" },
  medium: { label: "MEDIUM", symbol: "■" },
  low: { label: "LOW", symbol: "●" },
  info: { label: "INFO", symbol: "○" }
};

export function SeverityBadge({ severity = "info" }: { severity?: EventSeverity }) {
  const meta = SEVERITY_META[severity] ?? SEVERITY_META.info;
  return (
    <span className={`aegis-sev aegis-sev-${severity}`} aria-label={`Severity ${meta.label}`}>
      <span aria-hidden="true">{meta.symbol}</span>
      <span>{meta.label}</span>
    </span>
  );
}
