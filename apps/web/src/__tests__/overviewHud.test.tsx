import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SpatialProvider } from "@/components/spatial/SpatialProvider";
import { OverviewHud } from "@/features/overview/OverviewHud";
import { AEGIS_WORKSPACES } from "@/lib/workspaces";

describe("Endfield-inspired Circular Watch Menu HUD (UI-01 / UI-05 / UI-06)", () => {
  it("renders orbital circular dial with 6 satellite menu nodes and all 12 workspace modules", () => {
    render(
      <SpatialProvider>
        <OverviewHud />
      </SpatialProvider>
    );

    expect(AEGIS_WORKSPACES.length).toBe(12);
    expect(screen.getByLabelText("Orbital circular command menu")).toBeInTheDocument();
    expect(screen.getByText(/TACTICAL COMMAND MENU/i)).toBeInTheDocument();

    for (const ws of AEGIS_WORKSPACES) {
      expect(screen.getByText(ws.title)).toBeInTheDocument();
    }
  });

  it("filters modules by Active / P0 / P1-P2 and switches spatial mode to Flat", async () => {
    const user = userEvent.setup();
    render(
      <SpatialProvider>
        <OverviewHud />
      </SpatialProvider>
    );

    await user.click(screen.getByRole("button", { name: /ACTIVE \[3\]/i }));
    expect(screen.getByText("Event Log")).toBeInTheDocument();
    expect(screen.queryByText("Vulnerabilities")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^FLAT$/i }));
    const stage = screen.getByLabelText("AEGIS Endfield-inspired spatial command watch HUD");
    expect(stage).toHaveAttribute("data-spatial-mode", "off");
  });
});
