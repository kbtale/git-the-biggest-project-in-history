import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import App from "./App.svelte";

describe("App shell", () => {
  it("renders the Heavig Corp mission shell and toggles theme cleanly", async () => {
    const user = userEvent.setup();
    render(App);

    expect(
      screen.getByRole("heading", { name: "Git: The Biggest Project in History" }),
    ).toBeInTheDocument();

    const themeSwitch = screen.getByRole("switch", { name: "Blueprint Light" });
    expect(themeSwitch).toHaveAttribute("aria-checked", "false");
    expect(document.documentElement.dataset.theme).toBe("war-room");

    await user.click(themeSwitch);
    expect(themeSwitch).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.theme).toBe("blueprint");
  });
});
