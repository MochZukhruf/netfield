"use client";

import Link from "next/link";
import type { OperatorProfile } from "@/lib/security/rbac";

interface HudBottomArcProps {
  spatialOff?: boolean;
  onToggleFlat?: () => void;
  operator?: OperatorProfile | null;
  onOpenModule?: (href: string, origin: "bottom" | "profile") => void;
}

export function HudBottomArc({
  spatialOff = false,
  onToggleFlat,
  operator = null,
  onOpenModule
}: HudBottomArcProps) {
  const roleLabel = operator?.roles[0]?.toUpperCase() ?? "DEMO";
  const shortUid = operator ? operator.id.slice(0, 8).toUpperCase() : "AEGIS-LAB-01";
  const profileHref = operator ? "/settings" : "/login";

  const intercept = (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
    origin: "bottom" | "profile"
  ) => {
    if (
      onOpenModule &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      event.button === 0
    ) {
      event.preventDefault();
      onOpenModule(href, origin);
    }
  };

  return (
    <>
      {/* Bottom-Left Red Power / Flat-Mode Orb (exact quit_icon.png + quit_icon_bg.png) */}
      {onToggleFlat && (
        <button
          type="button"
          className="hud-quit-orb"
          data-flat={spatialOff ? "true" : "false"}
          aria-label={spatialOff ? "Resume watch motion" : "Pause watch motion"}
          title={spatialOff ? "Resume spatial watch tilt" : "Switch to flat mode"}
          onClick={onToggleFlat}
        >
          <span className="hud-quit-bg" aria-hidden="true" />
          <span className="hud-quit-glyph" aria-hidden="true" />
        </button>
      )}

      {/* Bottom-Left Operator Profile Card (exact business_card_topic_bp_1_3.png + icon_user_avatar_frame_bp_1.png) */}
      <Link
        href={profileHref}
        className="hud-profile"
        aria-label="Operator profile status"
        title={operator ? `Operator ${operator.username} (${roleLabel}) settings` : "Sign in to AEGIS operator session"}
        onClick={(e) => intercept(e, profileHref, "profile")}
      >
        <span className="hud-profile-backdrop" aria-hidden="true" />
        <span className="hud-portrait-wrap" aria-hidden="true">
          <span className="hud-portrait" />
          <span className="hud-portrait-frame" />
        </span>
        <div className="hud-profile-details">
          <strong>{operator ? operator.username : "Lab Operator"}</strong>
          <div className="hud-profile-level">
            <b>{operator ? operator.permissions.length : 60}</b>
            <span>
              Authority
              <br />
              <em>{operator ? `${roleLabel} · LIVE` : "SIGN IN · DEMO"}</em>
            </span>
          </div>
          <small>UID: {shortUid}</small>
        </div>
        <span className="hud-profile-mark" aria-hidden="true">
          ❯❯
        </span>
      </Link>

      {/* Lower Curved Gold Quick-Action Arc using EXACT WatchSource plates (watchfactory_bg.png & watchfactory_r_bg.png) */}
      <nav className="hud-gold-arc" aria-label="Bottom quick action arc">
        <span className="hud-gold-underlay" aria-hidden="true" />

        <Link
          href="/events"
          aria-label="Event Log"
          className="hud-gold-tab hud-gold-tab-left"
          onClick={(e) => intercept(e, "/events", "bottom")}
        >
          <span className="hud-gold-plate" aria-hidden="true" />
          <span className="hud-gold-tab-inner">
            <span className="hud-gold-icon hud-gold-icon-left" aria-hidden="true" />
            <span>Event Log</span>
          </span>
        </Link>

        <Link
          href="/settings"
          aria-label="Activity"
          className="hud-gold-tab hud-gold-tab-right"
          onClick={(e) => intercept(e, "/settings", "bottom")}
        >
          <span className="hud-gold-plate" aria-hidden="true" />
          <span className="hud-gold-tab-inner">
            <span>Activity</span>
            <span className="hud-gold-icon hud-gold-icon-right" aria-hidden="true" />
          </span>
        </Link>

        <i className="hud-gold-notch-pip" aria-hidden="true" />
      </nav>

      {/* Lower Center AEGIS Wordmark backed by official ui_main_menu_logo_bloom.png */}
      <div className="hud-wordmark" aria-hidden="true">
        <span className="hud-wordmark-bloom" />
        <span>AEGIS</span>
      </div>
    </>
  );
}
