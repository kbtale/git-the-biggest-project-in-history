import { expect, type Locator, type Page, test } from "@playwright/test";

async function assertHudClear(page: Page) {
  const overlap = await page.evaluate(() => {
    const loc = document.querySelector("[data-hud-location]")?.getBoundingClientRect();
    const chap = document.querySelector("[data-hud-chapter]")?.getBoundingClientRect();
    if (!loc || !chap) return false;
    return loc.right > chap.left - 4 && loc.bottom > chap.top && loc.top < chap.bottom;
  });
  expect(overlap).toBe(false);
}

async function walkTowardsX(page: Page, key: "KeyA" | "KeyD" | "KeyW" | "KeyS", presses: number) {
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press(key, { delay: 75 });
  }
}

async function advanceStoryDialogue(page: Page, target: Locator, maxClicks = 16) {
  for (let i = 0; i < maxClicks; i++) {
    if (await target.isVisible()) return;
    const choice = page.locator("button.paper-choice-slip").first();
    if (await choice.isVisible()) {
      await choice.click();
    } else {
      await page.getByRole("button", { name: /Continue dialogue/i }).click();
    }
  }
}

async function solveSubBasementExploreQuest(
  page: Page,
  pickupItemPattern: RegExp,
  pickupScreenshot?: string,
) {
  const exploreBar = page.locator("[data-explore-bar]");
  await expect(exploreBar).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Terminal" })).toHaveCount(0);

  await walkTowardsX(page, "KeyW", 11);
  await walkTowardsX(page, "KeyD", 10);

  const interactBtn = page.locator("[data-explore-interact]");
  for (let i = 0; i < 6; i++) {
    const label = (await interactBtn.textContent().catch(() => "")) ?? "";
    if (pickupItemPattern.test(label)) break;
    await page.keyboard.press("KeyD", { delay: 65 });
  }
  await expect(interactBtn).toContainText(pickupItemPattern);
  await page.keyboard.press("KeyE");
  await expect(page.locator("[data-explore-item]")).toContainText(pickupItemPattern);
  if (pickupScreenshot) {
    await page.waitForTimeout(250);
    await page.screenshot({ path: pickupScreenshot });
  }

  await walkTowardsX(page, "KeyA", 16);
  for (let i = 0; i < 8; i++) {
    const label = (await interactBtn.textContent().catch(() => "")) ?? "";
    if (/Unlock/i.test(label)) break;
    await page.keyboard.press("KeyA", { delay: 65 });
  }
  await expect(interactBtn).toContainText(/Unlock/i);
  await page.keyboard.press("KeyE");
}

test.describe("Git: The Biggest Project in History - Visual Novel & Guided Terminal QA", () => {
  test("plays from minimal Title Screen through VN choices, guided CRT terminal steps, and aftermath with zero console errors", async ({
    page,
  }) => {
    test.setTimeout(180_000);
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
    await expect(page.getByRole("button", { name: "Skip to Terminal" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Auto:/i })).toHaveCount(0);

    await page.getByRole("button", { name: /Continue dialogue/i }).click();
    await page.waitForTimeout(950);
    await page.screenshot({ path: "test-results/vn-02-dialogue-stage.png" });

    const choiceBtn = page.getByRole("button", {
      name: /Does Sovereign tier include basic healthcare/i,
    });
    await advanceStoryDialogue(page, choiceBtn, 6);
    await expect(choiceBtn).toBeVisible();
    await assertHudClear(page);
    const choiceTopRatio = await page.evaluate(() => {
      const firstChoice = document
        .querySelector("button.paper-choice-slip")
        ?.getBoundingClientRect();
      return firstChoice ? firstChoice.top / window.innerHeight : 0;
    });
    expect(choiceTopRatio).toBeGreaterThan(0.5);
    await page.waitForTimeout(200);
    await page.screenshot({ path: "test-results/vn-03-choice-overlay.png" });

    await choiceBtn.click();

    const exploreBar = page.locator("[data-explore-bar]");
    await advanceStoryDialogue(page, exploreBar, 6);
    await expect(exploreBar).toBeVisible();
    await expect(exploreBar).toContainText(/Keycard #4,091/i);
    await expect(page.getByRole("button", { name: "Open Terminal" })).toHaveCount(0);
    await assertHudClear(page);
    await page.waitForTimeout(450);
    await page.screenshot({ path: "test-results/vn-03b-explore-quest.png" });

    await solveSubBasementExploreQuest(
      page,
      /Keycard #4,091/i,
      "test-results/vn-03c-explore-pickup.png",
    );

    const terminalInput = page.locator("#git-terminal-input");
    await advanceStoryDialogue(page, terminalInput, 6);
    await expect(terminalInput).toBeVisible();
    await expect(page.getByText("Step 1 of 2")).toBeVisible();
    await page.waitForTimeout(950);
    await page.screenshot({ path: "test-results/vn-04-crt-terminal.png" });

    await terminalInput.fill("git add -p alignment.ts");
    const dissectorOverflow = await page.evaluate(() => {
      const el = document.querySelector('[aria-label="Live command and flag dissector"]');
      return el ? el.scrollWidth > el.clientWidth : false;
    });
    expect(dissectorOverflow).toBe(false);
    await page.screenshot({ path: "test-results/vn-04-crt-terminal.png" });
    await terminalInput.press("Enter");
    await expect(page.getByText(/Interactive Patch Staging/)).toBeVisible();
    await page.getByRole("button", { name: "Stage Selected Hunks" }).click();

    await expect(page.getByText("Step 2 of 2")).toBeVisible();
    await terminalInput.fill('git commit -m "feat: calibrate alignment threshold"');
    await terminalInput.press("Enter");

    await expect(page.getByText(/Aftermath/)).toBeVisible();
    await page.screenshot({ path: "test-results/vn-05-aftermath.png" });

    const ch2Header = page.getByText(/Act 1, Ch\. 2: The Sacred Trunk/);
    await advanceStoryDialogue(page, ch2Header, 6);
    await expect(ch2Header).toBeVisible();
    await expect(page.getByText(/Incident Resolved/i)).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
    await page.screenshot({ path: "test-results/vn-05b-esc-menu.png" });
    await page.getByRole("button", { name: "Chapters", exact: true }).click();
    await page.getByRole("button", { name: /03\. Frictionless Alignment/ }).click();
    await page.getByRole("button", { name: /Continue dialogue/i }).click();
    await expect(page.locator("[data-story-ripple]")).toContainText(
      "Trevor remembers your Day 1 healthcare jab",
    );

    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Chapters", exact: true }).click();
    await page.getByRole("button", { name: /04\. Conflicting Visions of Humanity/ }).click();

    await advanceStoryDialogue(page, exploreBar, 12);
    await solveSubBasementExploreQuest(page, /Security Audit Spec/i);
    await advanceStoryDialogue(page, terminalInput, 6);

    await terminalInput.fill("git merge feat/sovereign-tier");
    await terminalInput.press("Enter");
    await expect(page.getByText("Merge Conflict Resolver")).toBeVisible();
    await page.getByRole("button", { name: "Keep Both" }).click();
    await page.getByRole("button", { name: "Save Resolved File" }).click();

    await page.getByRole("button", { name: "Manual", exact: true }).click();
    await page.getByPlaceholder(/Search e\.g\./).fill("filter-repo");
    await expect(page.getByText("git filter-repo", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    await terminalInput.fill("git add pricing.ts");
    await terminalInput.press("Enter");
    await terminalInput.fill('git commit -m "merge: sovereign tier + audit"');
    await terminalInput.press("Enter");

    await expect(page.getByText(/Aftermath/)).toBeVisible();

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
    await advanceStoryDialogue(page, page.locator("[data-explore-bar]"), 10);
    await solveSubBasementExploreQuest(page, /Keycard #4,091/i);
    await advanceStoryDialogue(page, page.locator("#git-terminal-input"), 6);
    await expect(page.getByText("Step 1 of 2")).toBeVisible();
    await page.locator("#git-terminal-input").fill("git add -p alignment.ts");
    const dissectorOverflow960 = await page.evaluate(() => {
      const el = document.querySelector('[aria-label="Live command and flag dissector"]');
      return el ? el.scrollWidth > el.clientWidth : false;
    });
    expect(dissectorOverflow960).toBe(false);
    await page.screenshot({ path: "test-results/vn-07-pane-960-terminal.png" });

    const overflow960 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow960).toBe(false);

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");
    await page.getByRole("button", { name: /^New Game$/i }).click();
    await expect(page.getByText(/Act 1, Ch\. 1/)).toBeVisible();
    await assertHudClear(page);
    await page.screenshot({ path: "test-results/vn-08-tablet-768-dialogue.png" });

    const overflow768 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow768).toBe(false);
  });
});
