import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App.svelte";

describe("Visual Novel + CRT Git campaign playthrough", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("heavig.providence.instantText", "true");
  });

  it("opens on the Title Screen, plays Chapter 1 VN dialogue & choice, solves Git crisis, and enters aftermath", async () => {
    const user = userEvent.setup();
    render(App);

    expect(
      screen.getByRole("heading", { name: "GIT: THE BIGGEST PROJECT IN HISTORY" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /New Game/i }));

    expect(
      await screen.findByText(/ACT 1 \/\/ CH 1: Day One at One Heavig Way/),
    ).toBeInTheDocument();

    for (let i = 0; i < 6; i++) {
      const choiceGroup = screen.queryByText(/DECISION \/\/ CHOOSE YOUR RESPONSE/);
      if (choiceGroup) break;
      await user.click(screen.getByRole("button", { name: /Continue dialogue/i }));
    }

    expect(screen.getByText(/DECISION \/\/ CHOOSE YOUR RESPONSE/)).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /Does Sovereign tier include basic healthcare/i }),
    );

    for (let i = 0; i < 6; i++) {
      if (screen.queryByLabelText(/intern@providence-365/)) break;
      await user.click(screen.getByRole("button", { name: /Continue dialogue/i }));
    }

    const input = await screen.findByLabelText(/intern@providence-365/);
    await user.type(input, "git add -p alignment.ts{Enter}");

    expect(await screen.findByText(/Interactive Patch Staging/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stage Selected Hunks" }));

    await user.type(input, 'git commit -m "feat: calibrate threshold"{Enter}');

    expect(await screen.findByText(/Aftermath/)).toBeInTheDocument();

    for (let i = 0; i < 5; i++) {
      if (screen.queryByText(/INCIDENT RESOLVED/)) break;
      await user.click(screen.getByRole("button", { name: /Continue dialogue/i }));
    }

    expect(await screen.findByText(/INCIDENT RESOLVED/)).toBeInTheDocument();
    expect(screen.getByText("Git Wizard")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next Chapter ->" }));
    expect(await screen.findByText(/ACT 1 \/\/ CH 2: The Sacred Trunk/)).toBeInTheDocument();
  });
});
