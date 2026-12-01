"use client";

import { useEffect, type ReactNode } from "react";

interface ScreenSpaceOverlayProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Renders inspection drawers and dialogs strictly in flat screen-space outside 3D transforms (UI-08).
 * Supports Escape key dismissal and explicit close button for keyboard users.
 */
export function ScreenSpaceOverlay({ open, title, onClose, children }: ScreenSpaceOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="screen-space-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-screen-space="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="screen-space-drawer">
        <div className="aegis-panel-header">
          <h2 className="aegis-panel-title">{title}</h2>
          <button type="button" className="aegis-btn" onClick={onClose} aria-label="Close inspection drawer">
            CLOSE [ESC]
          </button>
        </div>
        <div className="aegis-panel-body">{children}</div>
      </div>
    </div>
  );
}
