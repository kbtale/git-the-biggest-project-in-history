import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App.svelte";

describe("Visual Novel + CRT Git campaign playthrough", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("heavig.providence.instantText", "true");
  });

  it("opens on the Title Screen, plays Chapter 1 VN dialogue & choice, guides Step 1 -> Step 2, and enters aftermath", async () => {
    const user = userEvent.setup();
    render(App);

    expect(
      screen.getByRole("heading", { name: "GIT: THE BIGGEST PROJECT IN HISTORY" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^New Game$/i }));

    expect(await screen.findByText(/Act 1, Ch\. 1: Day One at One Heavig Way/)).toBeInTheDocument();

    for (let i = 0; i < 6; i++) {
      if (screen.queryByRole("button", { name: /Does Sovereign tier include basic healthcare/i })) {
        break;
      }
      await user.click(screen.getByRole("button", { name: /Continue dialogue/i }));
    }

    await user.click(
      screen.getByRole("button", { name: /Does Sovereign tier include basic healthcare/i }),
    );

    for (let i = 0; i < 6; i++) {
      if (screen.queryByRole("button", { name: "Open Terminal" })) break;
      await user.click(screen.getByRole("button", { name: /Continue dialogue/i }));
    }

    expect(
      await screen.findByText(/Explore the room or walk to the glowing workstation/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open Terminal" }));

    expect(await screen.findByText("Step 1 of 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Walk Room" }));
    expect(await screen.findByRole("button", { name: "Open Terminal" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open Terminal" }));

    const input = await screen.findByLabelText(/intern@providence-365/);
    await user.type(input, "git add -p alignment.ts{Enter}");

    expect(await screen.findByText(/Interactive Patch Staging/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stage Selected Hunks" }));

    expect(await screen.findByText("Step 2 of 2")).toBeInTheDocument();
    await user.type(input, 'git commit -m "feat: calibrate threshold"{Enter}');

    expect(await screen.findByText(/Aftermath/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Skip to Terminal" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Auto:/i })).not.toBeInTheDocument();

    for (let i = 0; i < 6; i++) {
      if (screen.queryByText(/Act 1, Ch\. 2: The Sacred Trunk/)) break;
      await user.click(screen.getByRole("button", { name: /Continue dialogue/i }));
    }

    expect(await screen.findByText(/Act 1, Ch\. 2: The Sacred Trunk/)).toBeInTheDocument();
    expect(screen.queryByText(/Incident Resolved/i)).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(await screen.findByRole("button", { name: "Resume" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Title Screen" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Resume" }));
  }, 15_000);
});
