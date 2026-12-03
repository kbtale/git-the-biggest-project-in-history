import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App.svelte";

describe("Mission Desk full chapter playthrough and progression", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("completes Chapter 1 via patch stager, celebrates victory, and advances to Chapter 2", async () => {
    const user = userEvent.setup();
    render(App);

    expect(
      screen.getByRole("heading", { name: "Git: The Biggest Project in History" }),
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/intern@providence-365/);
    await user.type(input, "git add -p alignment.ts{Enter}");

    expect(await screen.findByText(/Interactive Patch Staging/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stage Selected Hunks" }));

    await user.type(input, 'git commit -m "feat: calibrate threshold"{Enter}');

    expect(await screen.findByText(/INCIDENT RESOLVED/)).toBeInTheDocument();
    expect(screen.getByText("Git Wizard")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next Incident ->" }));
    expect(await screen.findByText(/Ch\. 2: The Sacred Trunk/)).toBeInTheDocument();
  });
});
