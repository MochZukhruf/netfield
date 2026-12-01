import type { ReactNode } from "react";

interface FlatWorkspaceProps {
  children: ReactNode;
  ariaLabel: string;
}

/**
 * Guarantees strictly 2D screen-space layout for analyst tables, forms, and filters (UI-08).
 */
export function FlatWorkspace({ children, ariaLabel }: FlatWorkspaceProps) {
  return (
    <section className="flat-workspace" aria-label={ariaLabel} data-workspace-mode="flat">
      {children}
    </section>
  );
}
