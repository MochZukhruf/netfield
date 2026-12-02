"use client";

import { useState } from "react";
import type { SpatialMode } from "@/components/spatial/InputArbiter";
import type { CenterLensTab } from "./HudLeftWing";

interface HudTopHeaderProps {
  totalEvents: number;
  authFailures: number;
  uniqueHosts: number;
  clockTime: string;
  clockDate: string;
  spatialMode: SpatialMode;
  onSelectTab: (tab: CenterLensTab) => void;
}

const CLOCK_STYLES = ["stacked", "digital", "split", "dial", "rail"] as const;
type ClockStyle = (typeof CLOCK_STYLES)[number];

const CLOCK_STYLE_LABELS: Record<ClockStyle, string> = {
  stacked: "Stacked",
  digital: "Digital",
  split: "Split",
  dial: "Dial",
  rail: "Rail"
};

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

function parseClockParts(clockTime: string, clockDate: string) {
  const parts = clockTime.split(":");
  const hour = Number.parseInt(parts[0] ?? "0", 10) || 0;
  const minute = Number.parseInt(parts[1] ?? "0", 10) || 0;
  const second = Number.parseInt(parts[2] ?? "0", 10) || 0;
  const hm = `${parts[0] ?? "00"}:${parts[1] ?? "00"}`;
  const ss = parts[2] ?? "00";
  const dayCode = clockDate.slice(0, 3).toUpperCase();
  const weekdayIdx = WEEKDAYS.indexOf(dayCode as (typeof WEEKDAYS)[number]);
  return { hour, minute, second, hm, ss, weekdayIdx };
}

/**
 * Exact 1:1 EndfieldHUD Desktop Header Overlays (HUDOverlayLayout.swift + BannerNode Clock):
 * - Top-Left: AEGISHUD / SYSTEM INTERFACE title
 * - Upper-Left: Two slanted facility/security hazard alert tags (amber hazard stripe + triangle)
 * - Top-Right-of-Center: Mirrored AP/Telemetry gauge capsule (item_ap.png + count)
 * - Top-Right: 5-style EndfieldHUD Live UTC Clock Widget backed by ui_main_menu_banner_bg_1.png
 */
export function HudTopHeader({
  totalEvents,
  authFailures,
  uniqueHosts,
  clockTime,
  clockDate,
  spatialMode,
  onSelectTab
}: HudTopHeaderProps) {
  const [styleIdx, setStyleIdx] = useState(0);
  const style = CLOCK_STYLES[styleIdx];
  const { hour, minute, second, hm, ss, weekdayIdx } = parseClockParts(clockTime, clockDate);

  const cycleClockStyle = () => setStyleIdx((prev) => (prev + 1) % CLOCK_STYLES.length);
  const swipeStartRef = useState<{ x: number; y: number } | null>(null);
  const [swipeStart, setSwipeStart] = swipeStartRef;

  const handleClockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setSwipeStart({ x: e.clientX, y: e.clientY });
  };

  const handleClockPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStart) return;
    const dx = e.clientX - swipeStart.x;
    const dy = e.clientY - swipeStart.y;
    setSwipeStart(null);
    if (Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy)) {
      const dir = dx < 0 ? 1 : -1;
      setStyleIdx((prev) => (prev + dir + CLOCK_STYLES.length) % CLOCK_STYLES.length);
    }
  };

  const hourAngle = ((hour % 12) + minute / 60) * 30;
  const minuteAngle = (minute + second / 60) * 6;
  const secondAngle = second * 6;
  const dayProgressPct = Math.min(100, Math.max(2, ((hour * 60 + minute) / 1440) * 100));

  return (
    <header className="hud-header">
      {/* Top-Left Title Block (matches ENDFIELDHUD / SYSTEM INTERFACE) */}
      <div className="hud-brand-block">
        <div className="hud-brand-title">AEGISHUD</div>
        <div className="hud-brand-sub">SYSTEM INTERFACE</div>
      </div>

      {/* Two Slanted Facility/Security Alert Tags above Left Wing (matches DISK / RAM alerts) */}
      <div className="hud-alerts-col" role="group" aria-label="Security telemetry alerts">
        <button type="button" className="hud-alert-tag" onClick={() => onSelectTab("events")}>
          <span className="hud-alert-hazard" aria-hidden="true" />
          <span className="hud-alert-tri" aria-hidden="true">▲</span>
          <span className="hud-alert-text">
            EVENTS <b>{String(totalEvents).padStart(2, "0")}</b> DEMO
          </span>
          <span className="hud-alert-x" aria-hidden="true">×</span>
        </button>
        <button type="button" className="hud-alert-tag" onClick={() => onSelectTab("security")}>
          <span className="hud-alert-hazard" aria-hidden="true" />
          <span className="hud-alert-tri" aria-hidden="true">▲</span>
          <span className="hud-alert-text">
            AUTH FAIL <b>{String(authFailures).padStart(2, "0")}</b> · {uniqueHosts} HOSTS
          </span>
          <span className="hud-alert-x" aria-hidden="true">×</span>
        </button>
      </div>

      {/* Top-Right-of-Center Mirrored Sanity/Telemetry Gauge (item_ap.png + 07 / 12) */}
      <button
        type="button"
        className="hud-sanity-pill"
        aria-label="Synthetic event telemetry ratio"
        onClick={() => onSelectTab("events")}
      >
        <span className="hud-sanity-icon" aria-hidden="true" />
        <span className="hud-sanity-value">
          {String(totalEvents).padStart(2, "0")} <small>/ 12</small>
        </span>
      </button>

      {/* Top-Right 5-Style EndfieldHUD Live UTC Clock Widget (BannerNode @ 1308,129,418x169) */}
      <div className="hud-clock-wrap" role="region" aria-label="Operational clock">
        <div
          className="hud-clock-card"
          data-clock-style={style}
          onClick={cycleClockStyle}
          onPointerDown={handleClockPointerDown}
          onPointerUp={handleClockPointerUp}
          onPointerCancel={() => setSwipeStart(null)}
          title={`Clock face: ${CLOCK_STYLE_LABELS[style]} — tap or swipe to switch`}
        >
          <span className="hud-clock-banner-bg" aria-hidden="true" />
          <div className="hud-clock-body">
            {style === "stacked" && (
              <>
                <div className="hud-clock-datebar">
                  <span>{clockDate}</span>
                  <span>UTC</span>
                </div>
                <div className="hud-clock-row">
                  <time className="hud-clock-digits" aria-label="UTC operational clock">
                    {clockTime}
                  </time>
                  <div className="hud-clock-eq" aria-hidden="true">
                    {WEEKDAYS.map((day, idx) => (
                      <span
                        key={day}
                        data-today={idx === weekdayIdx ? "true" : "false"}
                        style={{ height: idx === weekdayIdx ? "100%" : "68%" }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {style === "digital" && (
              <div className="hud-clock-digital">
                <time className="hud-clock-digits" aria-label="UTC operational clock">
                  {clockTime}
                </time>
                <div className="hud-clock-ruler-row">
                  <span className="hud-clock-subdate">{clockDate}</span>
                  <div className="hud-clock-ruler" aria-hidden="true">
                    {Array.from({ length: 30 }).map((_, idx) => (
                      <i
                        key={idx}
                        data-active={idx * 2 <= second ? "true" : "false"}
                        data-tall={idx % 5 === 0 ? "true" : "false"}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {style === "split" && (
              <div className="hud-clock-split">
                <time className="hud-clock-digits hud-clock-hm" aria-label="UTC operational clock">
                  {clockTime}
                </time>
                <span className="hud-clock-split-hm" aria-hidden="true">
                  {hm}
                </span>
                <span className="hud-clock-split-div" aria-hidden="true" />
                <div className="hud-clock-split-side" aria-hidden="true">
                  <b>{ss}</b>
                  <span>{clockDate}</span>
                  <div className="hud-clock-secbar">
                    <i style={{ width: `${((second + 1) / 60) * 100}%` }} />
                  </div>
                </div>
              </div>
            )}

            {style === "dial" && (
              <div className="hud-clock-dial">
                <svg className="hud-clock-dial-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" stroke="rgba(255,227,39,0.55)" strokeWidth="1.6" />
                  {Array.from({ length: 12 }).map((_, i) => {
                    const rad = (i * 30 * Math.PI) / 180;
                    return (
                      <line
                        key={i}
                        x1={32 + Math.sin(rad) * 21}
                        y1={32 - Math.cos(rad) * 21}
                        x2={32 + Math.sin(rad) * 26}
                        y2={32 - Math.cos(rad) * 26}
                        stroke="rgba(255,227,39,0.72)"
                        strokeWidth={i % 3 === 0 ? "2" : "1.1"}
                      />
                    );
                  })}
                  <line
                    x1="32"
                    y1="32"
                    x2={32 + Math.sin((hourAngle * Math.PI) / 180) * 13}
                    y2={32 - Math.cos((hourAngle * Math.PI) / 180) * 13}
                    stroke="#f6f5ef"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <line
                    x1="32"
                    y1="32"
                    x2={32 + Math.sin((minuteAngle * Math.PI) / 180) * 19}
                    y2={32 - Math.cos((minuteAngle * Math.PI) / 180) * 19}
                    stroke="#f6f5ef"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <line
                    x1={32 - Math.sin((secondAngle * Math.PI) / 180) * 5}
                    y1={32 + Math.cos((secondAngle * Math.PI) / 180) * 5}
                    x2={32 + Math.sin((secondAngle * Math.PI) / 180) * 23}
                    y2={32 - Math.cos((secondAngle * Math.PI) / 180) * 23}
                    stroke="#ffe327"
                    strokeWidth="1.2"
                  />
                  <circle cx="32" cy="32" r="2.2" fill="#ffe327" />
                </svg>
                <div className="hud-clock-dial-info">
                  <time className="hud-clock-digits" aria-label="UTC operational clock">
                    {clockTime}
                  </time>
                  <span className="hud-clock-subdate">{clockDate} · UTC</span>
                </div>
              </div>
            )}

            {style === "rail" && (
              <div className="hud-clock-rail">
                <div className="hud-clock-rail-top">
                  <time className="hud-clock-digits" aria-label="UTC operational clock">
                    {clockTime}
                  </time>
                  <span className="hud-clock-subdate">{clockDate}</span>
                </div>
                <div className="hud-clock-dayrail" aria-hidden="true">
                  <div className="hud-clock-dayrail-track">
                    <i style={{ width: `${dayProgressPct}%` }} />
                  </div>
                  <span className="hud-clock-dayrail-cursor" style={{ left: `${dayProgressPct}%` }} />
                </div>
              </div>
            )}

            <div className="hud-clock-sep" aria-hidden="true" />
            <div className="hud-clock-meta">
              <span>WORK MODE · {spatialMode === "off" ? "FLAT" : spatialMode.toUpperCase()}</span>
              <span className="hud-clock-dot">● DEMO MODE</span>
            </div>
          </div>
        </div>

        {/* 5-bar Clock Style Selector Indicators right under the card */}
        <div className="hud-clock-indicators" role="tablist" aria-label="Clock face styles">
          {CLOCK_STYLES.map((item, idx) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={styleIdx === idx}
              aria-label={`${CLOCK_STYLE_LABELS[item]} clock style`}
              onClick={() => setStyleIdx(idx)}
            />
          ))}
        </div>
      </div>
    </header>
  );
}
