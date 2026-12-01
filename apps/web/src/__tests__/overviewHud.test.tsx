import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/security/ThemeProvider";
import { SpatialProvider } from "@/components/spatial/SpatialProvider";
import { OverviewHud } from "@/features/overview/OverviewHud";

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
  it("renders circular center map, left 4 curved tabs, right 2x5 tiles, yellow tabs, clock, and operator badge", () => {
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
  });

  it("switches center circular lens content via left curved tabs and toggles flat mode via power orb", async () => {
    const user = userEvent.setup();
    renderWatchHud();

    await user.click(screen.getByRole("button", { name: "Display" }));
    expect(screen.getByRole("button", { name: /Enable Gyro/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Recalibrate/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Events" }));
    expect(screen.getByRole("link", { name: /Open Flat Event Log/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Disable spatial motion/i }));
    const stage = screen.getByLabelText("AEGIS EndfieldHUD-style circular spatial watch interface");
    expect(stage).toHaveAttribute("data-spatial-mode", "off");
  });
});
