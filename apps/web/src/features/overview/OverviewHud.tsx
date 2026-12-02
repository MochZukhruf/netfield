"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/security/AuthProvider";
import { useTheme } from "@/components/security/ThemeProvider";
import { SpatialStage } from "@/components/spatial/SpatialStage";
import { useSpatialInput } from "@/components/spatial/SpatialProvider";
import { HudBottomArc } from "./hud/HudBottomArc";
import { HudCenterLens } from "./hud/HudCenterLens";
import { HudGlyph } from "./hud/HudGlyph";
import { HudLeftWing, type CenterLensTab } from "./hud/HudLeftWing";
import { HudModuleModal, type ModalOrigin } from "./hud/HudModuleModal";
import { HudOuterRings } from "./hud/HudOuterRings";
import { HudRightWing } from "./hud/HudRightWing";
import { HudTopHeader } from "./hud/HudTopHeader";
import { getDemoFixtureBundle } from "@/lib/eventSchema";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

const modulePairs = [
  ["/events", "/detections"],
  ["/assets", "/incidents"],
  ["/network", "/investigations"],
  ["/evidence", "/intelligence"],
  ["/automation", "/vulnerabilities"]
];
const rows = modulePairs.map((pair) => AEGIS_WORKSPACES.filter((ws) => pair.includes(ws.href)));

function formatUtcNow(date: Date): { time: string; dateStr: string } {
  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return {
    time: date.toISOString().slice(11, 19),
    dateStr: `${days[date.getUTCDay()]} ${months[date.getUTCMonth()]} ${date.getUTCDate()}`
  };
}

export function OverviewHud() {
  const { events } = useMemo(getDemoFixtureBundle, []);
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { snapshot, setMode, enableGyroFromUserGesture, recalibrateGyro } = useSpatialInput();
  const [lensTab, setLensTab] = useState<CenterLensTab>("system");
  const [activeModalHref, setActiveModalHref] = useState<string | null>(null);
  const [modalOrigin, setModalOrigin] = useState<ModalOrigin>("right");
  const [clock, setClock] = useState<{ time: string; dateStr: string }>({
    time: "06:00:00",
    dateStr: "TUE DEC 1"
  });
  const uniqueHosts = new Set(events.map((event) => event.asset_id)).size;
  const authFailures = events.filter((e) => e.category === "authentication" && e.outcome === "failure").length;

  const openModuleModal = (href: string, origin: ModalOrigin = "right") => {
    setModalOrigin(origin);
    setActiveModalHref(href);
  };

  useEffect(() => {
    const tick = () => {
      if (!document.hidden) setClock(formatUtcNow(new Date()));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      <div className="hud-stage-shell" data-modal-open={activeModalHref ? "true" : "false"}>
        <SpatialStage ariaLabel="AEGIS EndfieldHUD-style circular spatial watch interface">
          <HudOuterRings />
          <HudCenterLens
            activeTab={lensTab}
            events={events}
            snapshot={snapshot}
            theme={theme}
            onSelectMode={setMode}
            onEnableGyro={enableGyroFromUserGesture}
            onRecalibrate={recalibrateGyro}
            onToggleTheme={toggleTheme}
            onOpenModule={(href) => openModuleModal(href, "center")}
          />
          <HudTopHeader
            totalEvents={events.length}
            authFailures={authFailures}
            uniqueHosts={uniqueHosts}
            clockTime={clock.time}
            clockDate={clock.dateStr}
            spatialMode={snapshot.mode}
            onSelectTab={setLensTab}
          />
          <HudLeftWing activeTab={lensTab} onSelectTab={setLensTab} />
          <HudRightWing
            rows={rows}
            activeModuleHref={activeModalHref}
            onOpenModule={(href) => openModuleModal(href, "right")}
            onRecalibrate={recalibrateGyro}
            onToggleTheme={toggleTheme}
          />
          <HudBottomArc
            spatialOff={snapshot.mode === "off"}
            onToggleFlat={() => setMode(snapshot.mode === "off" ? "auto" : "off")}
            operator={user}
            onOpenModule={(href, origin) => openModuleModal(href, origin)}
          />
        </SpatialStage>
      </div>

      <HudModuleModal
        activeHref={activeModalHref}
        origin={modalOrigin}
        onSelectHref={(href) => setActiveModalHref(href)}
        onClose={() => setActiveModalHref(null)}
      />

      <footer className="hud-footer">
        <span className="hud-demo">
          <i /> Synthetic demo
        </span>
        <div className="hud-footer-controls">
          <button onClick={() => setLensTab("system")}>
            <HudGlyph name="radar" /> World Map
          </button>
          <button onClick={() => setLensTab("display")}>
            <HudGlyph name="sliders" /> Display controls
          </button>
          <button
            aria-label={snapshot.mode === "off" ? "Resume spatial motion" : "Disable spatial motion"}
            onClick={() => setMode(snapshot.mode === "off" ? "auto" : "off")}
          >
            <HudGlyph name="power" />
            {snapshot.mode === "off" ? "Resume motion" : "Flat mode"}
          </button>
        </div>
      </footer>
    </>
  );
}
