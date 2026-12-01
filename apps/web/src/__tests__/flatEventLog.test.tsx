import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { EventLogWorkspace } from "@/features/events/EventLogWorkspace";

describe("Flat Event Log Workspace & Screen-Space Overlay (AEG-003 / AEG-006 / UI-08)", () => {
  it("renders synthetic events inside a flat workspace and filters by query/outcome", async () => {
    const user = userEvent.setup();
    render(<EventLogWorkspace />);

    const workspace = screen.getByLabelText("Flat SIEM technical event log");
    expect(workspace).toHaveAttribute("data-workspace-mode", "flat");

    const rowsInitial = screen.getAllByRole("row");
    // 1 header row + 7 synthetic fixture rows
    expect(rowsInitial.length).toBe(8);

    const searchInput = screen.getByLabelText(/filter/i);
    await user.type(searchInput, "203.0.113.42");
    expect(screen.getAllByRole("row").length).toBe(2);

    await user.clear(searchInput);
    await user.type(searchInput, "nonexistent-host-xyz");
    expect(screen.getByRole("status")).toHaveTextContent(/no matching events/i);
  });

  it("supports keyboard row selection and Escape dismissal of screen-space inspection drawer", async () => {
    const user = userEvent.setup();
    render(<EventLogWorkspace />);

    const dataRows = screen.getAllByRole("row").slice(1);
    dataRows[0].focus();
    await user.keyboard("{ArrowDown}{Enter}");

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("data-screen-space", "true");
    expect(dialog).toHaveTextContent(/401 Unauthorized/i);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders explicit loading and error states (UI-01)", async () => {
    const user = userEvent.setup();
    render(<EventLogWorkspace />);

    await user.click(screen.getByRole("button", { name: /loading state/i }));
    expect(screen.getByRole("status")).toHaveTextContent(/querying normalized event store/i);

    await user.click(screen.getByRole("button", { name: /error state/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/telemetry backend unreachable/i);
  });
});
