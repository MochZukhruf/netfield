"use client";

import Link from "next/link";

interface HudBottomArcProps {
  spatialOff?: boolean;
  onToggleFlat?: () => void;
}

export function HudBottomArc({ spatialOff = false, onToggleFlat }: HudBottomArcProps) {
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
      <div className="hud-profile" aria-label="Operator profile status">
        <span className="hud-profile-backdrop" aria-hidden="true" />
        <span className="hud-portrait-wrap" aria-hidden="true">
          <span className="hud-portrait" />
          <span className="hud-portrait-frame" />
        </span>
        <div className="hud-profile-details">
          <strong>Lab Operator</strong>
          <div className="hud-profile-level">
            <b>60</b>
            <span>
              Authority
              <br />
              <em>MAX · DEMO</em>
            </span>
          </div>
          <small>UID: AEGIS-LAB-01</small>
        </div>
        <span className="hud-profile-mark" aria-hidden="true">
          ❯❯
        </span>
      </div>

      {/* Lower Curved Gold Quick-Action Arc using EXACT WatchSource plates (watchfactory_bg.png & watchfactory_r_bg.png) */}
      <nav className="hud-gold-arc" aria-label="Bottom quick action arc">
        <span className="hud-gold-underlay" aria-hidden="true" />

        <Link href="/events" aria-label="Event Log" className="hud-gold-tab hud-gold-tab-left">
          <span className="hud-gold-plate" aria-hidden="true" />
          <span className="hud-gold-tab-inner">
            <span className="hud-gold-icon hud-gold-icon-left" aria-hidden="true" />
            <span>Event Log</span>
          </span>
        </Link>

        <Link href="/settings" aria-label="Activity" className="hud-gold-tab hud-gold-tab-right">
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
