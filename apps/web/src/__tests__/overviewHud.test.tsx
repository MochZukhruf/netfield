import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/security/ThemeProvider";
import { SpatialProvider } from "@/components/spatial/SpatialProvider";
import { OverviewHud } from "@/features/overview/OverviewHud";
import { evaluateRightWingRowPose, RIGHT_WING_SLANT_KEYS, sampleHermiteCurve } from "@/features/overview/hud/slantCurve";
import {
  clampCamera,
  findCountryAt,
  formatCoordinates,
  isPointInsideMapCircle,
  type WorldMapCountry
} from "@/features/overview/hud/worldMapEngine";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() })
}));

function renderWatchHud() {
  return render(
    <ThemeProvider>
      <SpatialProvider>
        <OverviewHud />
      </SpatialProvider>
    </ThemeProvider>
  );
}

describe("1:1 EndfieldHUD Circular Radial Watch Interface (UI-01 / UI-05 / UI-06)", () => {
  it("renders circular center map, left 4 curved tabs, right 2x5 tiles, yellow tabs, 5-style clock, and operator badge", () => {
    renderWatchHud();

    expect(screen.getByRole("img", { name: /synthetic lab topology tactical map/i })).toBeInTheDocument();
    expect(screen.getByLabelText("UTC operational clock")).toBeInTheDocument();
    expect(screen.getByLabelText("Operator profile status")).toBeInTheDocument();
    expect(screen.getByLabelText("Tactical menu tiles")).toBeInTheDocument();

    // Left 4 curved tabs
    expect(screen.getByRole("button", { name: "System" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Display" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Events" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "About" })).toBeInTheDocument();

    // Bottom curved yellow action tabs
    const quickActions = within(screen.getByRole("navigation", { name: "Bottom quick action arc" }));
    expect(quickActions.getByRole("link", { name: "Event Log" })).toHaveAttribute("href", "/events");
    expect(quickActions.getByRole("link", { name: "Activity" })).toHaveAttribute("href", "/settings");
    expect(within(screen.getByLabelText("Tactical menu tiles")).getAllByRole("link")).toHaveLength(10);

    // 5-style EndfieldHUD clock style selector tabs
    const clockTabs = within(screen.getByRole("tablist", { name: "Clock face styles" })).getAllByRole("tab");
    expect(clockTabs).toHaveLength(5);
  });

  it("switches center circular lens content, cycles clock styles, zooms map, and toggles flat mode", async () => {
    const user = userEvent.setup();
    renderWatchHud();

    // Switch clock face to Dial style via indicator bar
    const dialTab = screen.getByRole("tab", { name: "Dial clock style" });
    await user.click(dialTab);
    expect(dialTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("UTC operational clock")).toBeInTheDocument();

    // Tap touch-friendly right-wing scroll button (for iPad/tablet without mouse wheel)
    const scrollDownBtn = screen.getByRole("button", { name: "Scroll tactical menu tiles down" });
    await user.click(scrollDownBtn);
    expect(screen.getByRole("button", { name: "Scroll tactical menu tiles up" })).toBeInTheDocument();

    // Zoom in world map and verify zoom readout updates (3.1 * 1.45 = 4.495 -> 4.5×)
    await user.click(screen.getByRole("button", { name: "Zoom in world map" }));
    expect(screen.getByText(/4\.5×/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Display" }));
    expect(screen.getByRole("button", { name: /Enable Gyro/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Recalibrate/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Events" }));
    expect(screen.getByRole("link", { name: /Open Flat Event Log/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Disable spatial motion/i }));
    const stage = screen.getByLabelText("AEGIS EndfieldHUD-style circular spatial watch interface");
    expect(stage).toHaveAttribute("data-spatial-mode", "off");
  });

  it("computes EndfieldHUD Hermite slant curve and WorldMap country hit-testing accurately", () => {
    // Hermite slant peaks in the middle of the arc (bulging around the right rim of the Watch circle)
    const bottomVal = sampleHermiteCurve(RIGHT_WING_SLANT_KEYS, 0);
    const midVal = sampleHermiteCurve(RIGHT_WING_SLANT_KEYS, 0.565);
    const topVal = sampleHermiteCurve(RIGHT_WING_SLANT_KEYS, 0.902);
    expect(midVal).toBeGreaterThan(bottomVal);
    expect(midVal).toBeGreaterThan(topVal);

    const rowTop = evaluateRightWingRowPose(0, 5, 0);
    const rowMid = evaluateRightWingRowPose(2, 5, 0);
    const rowBottom = evaluateRightWingRowPose(4, 5, 0);
    expect(rowMid.leftPct).toBeGreaterThan(rowTop.leftPct);
    expect(rowMid.leftPct).toBeGreaterThan(rowBottom.leftPct);

    // WorldMap camera wrapping & point-in-polygon focus detection
    const clamped = clampCamera({ centerX: 1.25, centerY: -2, zoom: 50 });
    expect(clamped.centerX).toBeCloseTo(0.25, 5);
    expect(clamped.zoom).toBe(10);
    expect(formatCoordinates(0.5, 0.5)).toBe("N 0.0° · E 0.0°");

    const sampleCountries: WorldMapCountry[] = [
      {
        id: "TEST",
        name: "Testland",
        b: [100, 100, 200, 200],
        c: [{ b: [100, 100, 200, 200], r: [[100, 100, 200, 100, 200, 200, 100, 200]] }]
      }
    ];
    expect(findCountryAt(150, 150, sampleCountries)?.id).toBe("TEST");
    expect(findCountryAt(250, 150, sampleCountries)).toBeNull();

    // Strict circular disc hit-test (inside circle zooms map; square corners outside bezel scroll instead)
    const circleRect = { left: 100, top: 100, width: 400, height: 400 };
    expect(isPointInsideMapCircle(300, 300, circleRect)).toBe(true);   // exact center
    expect(isPointInsideMapCircle(450, 300, circleRect)).toBe(true);   // inside right rim
    expect(isPointInsideMapCircle(110, 110, circleRect)).toBe(false);  // top-left square corner outside circle!
    expect(isPointInsideMapCircle(490, 490, circleRect)).toBe(false);  // bottom-right square corner outside circle!
  });

  it("opens right-wing modules in floating EndfieldHUD glassmorphism modal with fade-in/out without leaving Watch HUD", async () => {
    const user = userEvent.setup();
    renderWatchHud();

    const rightWing = within(screen.getByLabelText("Tactical menu tiles"));
    const eventLogTile = rightWing.getByRole("link", { name: "Event Log" });

    // Clicking a right-wing tile opens the floating glass modal instead of navigating away
    await user.click(eventLogTile);
    const dialog = screen.getByRole("dialog", { name: /Event Log floating tactical workspace/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("data-phase", "open");
    expect(document.body.dataset.hudModalOpen).toBe("true");
    expect(screen.getByText(/Technical Event Log — Flat Analyst Mode/i)).toBeInTheDocument();

    // Switching modules directly inside the modal via the quick-switcher rail
    const switcher = within(screen.getByRole("navigation", { name: "Switch floating module" }));
    await user.click(switcher.getByRole("button", { name: "Detections" }));
    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: /Detections floating tactical workspace/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Milestone M4 — Detection Engineering/i)).toBeInTheDocument();

    // Closing triggers smooth fade-out phase then unmounts and clears modal-open body flag
    await user.click(screen.getByRole("button", { name: /Close Detections modal/i }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /floating tactical workspace/i })).not.toBeInTheDocument();
    });
    expect(document.body.dataset.hudModalOpen).toBe("false");
  });
});
