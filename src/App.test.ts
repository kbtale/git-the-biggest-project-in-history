import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import App from "./App.svelte";

describe("Mission Desk UI and Interactive Resolvers", () => {
  it("runs git add -p patch stager dialog and opens the Field Manual", async () => {
    const user = userEvent.setup();
    render(App);

    expect(
      screen.getByRole("heading", { name: "Git: The Biggest Project in History" }),
    ).toBeInTheDocument();

    const themeSwitch = screen.getByRole("switch", { name: "Blueprint Light" });
    expect(themeSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(themeSwitch);
    expect(themeSwitch).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.theme).toBe("blueprint");

    const input = screen.getByLabelText(/intern@providence-365/);
    await user.type(input, "git add -p alignment.ts{Enter}");

    expect(await screen.findByText(/Interactive Patch Staging/)).toBeInTheDocument();
    const stageBtn = screen.getByRole("button", { name: "Stage Selected Hunks" });
    await user.click(stageBtn);

    expect(await screen.findByText(/Staged 1 hunk\(s\)/)).toBeInTheDocument();

    const manualBtn = screen.getByRole("button", { name: "Field Manual" });
    await user.click(manualBtn);
    expect(await screen.findByText(/Heavig Corp Git Command/)).toBeInTheDocument();
  });
});
