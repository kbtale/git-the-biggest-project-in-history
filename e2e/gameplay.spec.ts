import { expect, test } from "@playwright/test";

test.describe("Git: The Biggest Project in History - Visual Novel & Guided Terminal QA", () => {
  test("plays from minimal Title Screen through VN choices, guided CRT terminal steps, and aftermath with zero console errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err) => errors.push(err.message));

    await page.addInitScript(() => {
      localStorage.setItem("heavig.providence.instantText", "true");
    });

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "GIT: THE BIGGEST PROJECT IN HISTORY" }),
    ).toBeVisible();
    await page.waitForTimeout(950);
    await page.screenshot({ path: "test-results/vn-01-title-screen.png" });

    await page.getByRole("button", { name: /^New Game$/i }).click();
    await expect(page.getByText(/Act 1, Ch\. 1: Day One at One Heavig Way/)).toBeVisible();

    await page.getByRole("button", { name: /Continue dialogue/i }).click();
    await page.waitForTimeout(950);
    await page.screenshot({ path: "test-results/vn-02-dialogue-stage.png" });

    const choiceBtn = page.getByRole("button", {
      name: /Does Sovereign tier include basic healthcare/i,
    });
    for (let i = 0; i < 6; i++) {
      if (await choiceBtn.isVisible()) break;
      await page.getByRole("button", { name: /Continue dialogue/i }).click();
    }
    await expect(choiceBtn).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: "test-results/vn-03-choice-overlay.png" });

    await choiceBtn.click();

    for (let i = 0; i < 6; i++) {
      if (await page.locator("#git-terminal-input").isVisible()) break;
      await page.getByRole("button", { name: /Continue dialogue/i }).click();
    }

    const terminalInput = page.locator("#git-terminal-input");
    await expect(terminalInput).toBeVisible();
    await expect(page.getByText("Step 1 of 2")).toBeVisible();
    await page.waitForTimeout(950);
    await page.screenshot({ path: "test-results/vn-04-crt-terminal.png" });

    await terminalInput.fill("git add -p alignment.ts");
    await terminalInput.press("Enter");
    await expect(page.getByText(/Interactive Patch Staging/)).toBeVisible();
    await page.getByRole("button", { name: "Stage Selected Hunks" }).click();

    await expect(page.getByText("Step 2 of 2")).toBeVisible();
    await terminalInput.fill('git commit -m "feat: calibrate alignment threshold"');
    await terminalInput.press("Enter");

    await expect(page.getByText(/Aftermath/)).toBeVisible();
    await page.screenshot({ path: "test-results/vn-05-aftermath.png" });

    for (let i = 0; i < 5; i++) {
      if (await page.getByText(/Incident Resolved/i).isVisible()) break;
      await page.getByRole("button", { name: /Continue dialogue/i }).click();
    }
    await expect(page.getByText(/Incident Resolved/i)).toBeVisible();
    await page.getByRole("button", { name: "Next Chapter ->" }).click();
    await expect(page.getByText(/Act 1, Ch\. 2: The Sacred Trunk/)).toBeVisible();

    await page.getByRole("button", { name: "Chapters", exact: true }).click();
    await page.getByRole("button", { name: /04\. Conflicting Visions of Humanity/ }).click();
    await page.getByRole("button", { name: "Skip to Terminal" }).click();

    await terminalInput.fill("git merge feat/sovereign-tier");
    await terminalInput.press("Enter");
    await expect(page.getByText("Merge Conflict Resolver")).toBeVisible();
    await page.getByRole("button", { name: "Keep Both" }).click();
    await page.getByRole("button", { name: "Save Resolved File" }).click();

    await terminalInput.fill("git add pricing.ts");
    await terminalInput.press("Enter");
    await terminalInput.fill('git commit -m "merge: sovereign tier + audit"');
    await terminalInput.press("Enter");

    await expect(page.getByText(/Aftermath/)).toBeVisible();

    await page.getByRole("button", { name: "Manual", exact: true }).click();
    await page.getByPlaceholder(/Search e\.g\./).fill("filter-repo");
    await expect(page.getByText("git filter-repo", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    expect(errors).toEqual([]);
  });

  test("renders cleanly at 960x800 pane and 768x1024 tablet without overflow", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("heavig.providence.instantText", "true");
    });

    await page.setViewportSize({ width: 960, height: 800 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "GIT: THE BIGGEST PROJECT IN HISTORY" }),
    ).toBeVisible();
    await page.screenshot({ path: "test-results/vn-06-pane-960-title.png" });

    await page.getByRole("button", { name: /^New Game$/i }).click();
    await page.getByRole("button", { name: "Skip to Terminal" }).click();
    await expect(page.getByText("Step 1 of 2")).toBeVisible();
    await page.screenshot({ path: "test-results/vn-07-pane-960-terminal.png" });

    const overflow960 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow960).toBe(false);

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");
    await page.getByRole("button", { name: /^New Game$/i }).click();
    await expect(page.getByText(/Act 1, Ch\. 1/)).toBeVisible();
    await page.screenshot({ path: "test-results/vn-08-tablet-768-dialogue.png" });

    const overflow768 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow768).toBe(false);
  });
});
