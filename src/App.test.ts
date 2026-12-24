import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App.svelte";

const CONTINUE_DIALOGUE_RE = /Continue dialogue/i;
const NEW_GAME_RE = /^New Game$/i;
const CH1_HEADER_RE = /Act 1, Ch\. 1: Day One at One Heavig Way/;
const HEALTHCARE_CHOICE_RE = /Does Sovereign tier include basic healthcare/i;
const KEYCARD_OBJECTIVE_RE = /Find Intern Keycard #4,091 in Sub-Basement B/i;
const ACCESS_DENIED_RE = /ACCESS DENIED: Terminal Bay 04 requires Keycard #4,091/i;
const COLLECTED_KEYCARD_RE = /Collected: Keycard #4,091/i;
const KEYCARD_FOUND_RE = /Keycard #4,091 found: walk to CRT Workstation to unlock the terminal/i;
const TERMINAL_LABEL_RE = /intern@providence-365/;
const PATCH_STAGING_RE = /Interactive Patch Staging/;
const AFTERMATH_RE = /Aftermath/;
const AUTO_RE = /Auto:/i;
const CH2_HEADER_RE = /Act 1, Ch\. 2: The Sacred Trunk/;
const INCIDENT_RESOLVED_RE = /Incident Resolved/i;

async function clickContinueUntil(
  user: ReturnType<typeof userEvent.setup>,
  check: () => unknown,
  maxClicks = 6,
) {
  for (let i = 0; i < maxClicks; i++) {
    if (check()) return;
    await user.click(screen.getByRole("button", { name: CONTINUE_DIALOGUE_RE }));
  }
}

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

    await user.click(screen.getByRole("button", { name: NEW_GAME_RE }));

    expect(await screen.findByText(CH1_HEADER_RE)).toBeInTheDocument();

    await clickContinueUntil(user, () =>
      screen.queryByRole("button", { name: HEALTHCARE_CHOICE_RE }),
    );

    await user.click(screen.getByRole("button", { name: HEALTHCARE_CHOICE_RE }));

    await clickContinueUntil(user, () => screen.queryByText(KEYCARD_OBJECTIVE_RE));

    expect(await screen.findByText(KEYCARD_OBJECTIVE_RE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Terminal" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "CRT Workstation" }));
    expect(await screen.findByText(ACCESS_DENIED_RE)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Filing Cabinets" }));
    expect(await screen.findByText(COLLECTED_KEYCARD_RE)).toBeInTheDocument();
    expect(await screen.findByText(KEYCARD_FOUND_RE)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "CRT Workstation" }));

    await clickContinueUntil(user, () => screen.queryByLabelText(TERMINAL_LABEL_RE), 4);

    expect(await screen.findByText("Step 1 of 2")).toBeInTheDocument();

    const input = await screen.findByLabelText(TERMINAL_LABEL_RE);
    await user.type(input, "git add -p alignment.ts{Enter}");

    expect(await screen.findByText(PATCH_STAGING_RE)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stage Selected Hunks" }));

    expect(await screen.findByText("Step 2 of 2")).toBeInTheDocument();
    await user.type(input, 'git commit -m "feat: calibrate threshold"{Enter}');

    expect(await screen.findByText(AFTERMATH_RE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Skip to Terminal" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: AUTO_RE })).not.toBeInTheDocument();

    await clickContinueUntil(user, () => screen.queryByText(CH2_HEADER_RE));

    expect(await screen.findByText(CH2_HEADER_RE)).toBeInTheDocument();
    expect(screen.queryByText(INCIDENT_RESOLVED_RE)).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(await screen.findByRole("button", { name: "Resume" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Title Screen" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Resume" }));
  }, 15_000);
});
