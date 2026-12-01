"use client";

import { useEffect, useMemo, useState } from "react";
import { useTheme } from "@/components/security/ThemeProvider";
import { SpatialStage } from "@/components/spatial/SpatialStage";
import { useSpatialInput } from "@/components/spatial/SpatialProvider";
import { HudBottomArc } from "@/features/overview/hud/HudBottomArc";
import { HudCenterLens } from "@/features/overview/hud/HudCenterLens";
import { HudLeftWing, type CenterLensTab } from "@/features/overview/hud/HudLeftWing";
import { HudOuterRings } from "@/features/overview/hud/HudOuterRings";
import { HudRightWing } from "@/features/overview/hud/HudRightWing";
import { HudTopHeader } from "@/features/overview/hud/HudTopHeader";
import { getDemoFixtureBundle } from "@/lib/eventSchema";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

const RIGHT_WING_HREFS = [
  ["/events", "/detections"],
  ["/assets", "/incidents"],
  ["/network", "/investigations"],
  ["/evidence", "/intelligence"],
  ["/automation", "/vulnerabilities"]
];

function formatUtcClock(date: Date): { time: string; dateStr: string } {
  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return {
    time: date.toISOString().slice(11, 19),
    dateStr: `${days[date.getUTCDay()]} ${months[date.getUTCMonth()]} ${date.getUTCDate()}`
  };
}

export function OverviewHud() {
  const bundle = useMemo(() => getDemoFixtureBundle(), []);
  const { theme, toggleTheme } = useTheme();
  const { snapshot, setMode, enableGyroFromUserGesture, recalibrateGyro } = useSpatialInput();
  const [lensTab, setLensTab] = useState<CenterLensTab>("system");
  const [clock, setClock] = useState<{ time: string; dateStr: string }>({
    time: "06:00:00",
    dateStr: "TUE DEC 1"
  });

  useEffect(() => {
    setClock(formatUtcClock(new Date()));
    const timer = setInterval(() => {
      if (!document.hidden) {
        setClock(formatUtcClock(new Date()));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const authFailures = bundle.events.filter(
    (e) => e.category === "authentication" && e.outcome === "failure"
  ).length;
  const uniqueHosts = new Set(bundle.events.map((e) => e.host?.hostname).filter(Boolean)).size;

  const rightRows = useMemo(
    () =>
      RIGHT_WING_HREFS.map((pair) =>
        pair
          .map((href) => AEGIS_WORKSPACES.find((w) => w.href === href))
          .filter((w): w is NonNullable<typeof w> => Boolean(w))
      ),
    []
  );

  const motionEnabled = snapshot.mode !== "off" && !snapshot.reducedMotion;

  return (
    <SpatialStage ariaLabel="AEGIS EndfieldHUD-style circular spatial watch interface">
      <HudOuterRings motionEnabled={motionEnabled} />

      <HudTopHeader
        totalEvents={bundle.events.length}
        authFailures={authFailures}
        clockTime={clock.time}
        clockDate={clock.dateStr}
        spatialMode={snapshot.mode}
      />

      <HudCenterLens
        activeTab={lensTab}
        events={bundle.events}
        uniqueHosts={uniqueHosts}
        snapshot={snapshot}
        theme={theme}
        onSelectMode={setMode}
        onEnableGyro={() => {
          void enableGyroFromUserGesture();
        }}
        onRecalibrate={() => {
          recalibrateGyro();
        }}
        onToggleTheme={toggleTheme}
      />

      <HudLeftWing activeTab={lensTab} onSelectTab={setLensTab} />

      <HudRightWing
        rows={rightRows}
        spatialMode={snapshot.mode}
        theme={theme}
        onSelectMode={setMode}
        onToggleTheme={toggleTheme}
      />

      <HudBottomArc
        spatialMode={snapshot.mode}
        onToggleFlat={() => setMode(snapshot.mode === "off" ? "auto" : "off")}
      />
    </SpatialStage>
  );
}
