import type { ReactNode } from "react";

export type PanelStateKind = "loading" | "empty" | "error";

interface StatePanelProps {
  kind: PanelStateKind;
  title: string;
  description: string;
  action?: ReactNode;
}

export function StatePanel({ kind, title, description, action }: StatePanelProps) {
  const role = kind === "error" ? "alert" : "status";
  const prefix = kind === "loading" ? "[SYNC]" : kind === "error" ? "[FAULT]" : "[EMPTY]";

  return (
    <div
      role={role}
      className="aegis-panel"
      style={{
        padding: "24px 18px",
        borderStyle: kind === "empty" ? "dashed" : "solid",
        borderColor: kind === "error" ? "var(--aegis-status-err)" : undefined
      }}
    >
      <div className="aegis-mono" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
        {prefix} {title}
      </div>
      <p style={{ margin: 0, color: "var(--aegis-ink-secondary)", maxWidth: 640 }}>{description}</p>
      {action ? <div style={{ marginTop: 12 }}>{action}</div> : null}
    </div>
  );
}
