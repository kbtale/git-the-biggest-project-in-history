import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import App from "./App.svelte";

describe("Mission Desk UI", () => {
  it("renders the mission desk, executes git commands in terminal, and toggles theme", async () => {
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
    await user.type(input, "git status -sb{Enter}");

    expect(await screen.findByText(/M alignment\.ts/)).toBeInTheDocument();
  });
});
