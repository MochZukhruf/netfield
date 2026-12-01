import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ThemeProvider } from "@/components/security/ThemeProvider";
import { SpatialProvider } from "@/components/spatial/SpatialProvider";
import { OverviewHud } from "@/features/overview/OverviewHud";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

function renderWatchHud() {
  return render(
    <ThemeProvider>
      <SpatialProvider>
        <OverviewHud />
      </SpatialProvider>
    </ThemeProvider>
  );
}

describe("Endfield-style Full-Screen Watch Menu HUD (UI-01 / UI-05 / UI-06)", () => {
  it("renders operator pill, translucent orbital wheel with 6 orbs, and all 12 icon menu tiles", () => {
    renderWatchHud();

    expect(AEGIS_WORKSPACES.length).toBe(12);
    expect(screen.getByLabelText("Operator profile status")).toBeInTheDocument();
    expect(screen.getByLabelText("Orbital circular command menu")).toBeInTheDocument();
    expect(screen.getByLabelText("Tactical menu tiles")).toBeInTheDocument();
    expect(screen.getByLabelText("Synthetic event log ticker")).toBeInTheDocument();

    for (const ws of AEGIS_WORKSPACES) {
      expect(screen.getByText(ws.title)).toBeInTheDocument();
    }
  });

  it("filters modules by Active / P0 / P1-P2 and switches spatial mode to Flat", async () => {
    const user = userEvent.setup();
    renderWatchHud();

    await user.click(screen.getByRole("button", { name: /ACTIVE \[3\]/i }));
    expect(screen.getByText("Event Log")).toBeInTheDocument();
    expect(screen.queryByText("Vulnerabilities")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^FLAT$/i }));
    const stage = screen.getByLabelText("AEGIS Endfield-inspired spatial command watch HUD");
    expect(stage).toHaveAttribute("data-spatial-mode", "off");
  });
});
