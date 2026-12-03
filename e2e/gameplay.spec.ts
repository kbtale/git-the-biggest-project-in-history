import { expect, test } from "@playwright/test";

test.describe("Git: The Biggest Project in History - Real Browser QA", () => {
  test("plays Chapter 1, Chapter 4 conflict resolver, Chapter 10 interactive rebase, Field Manual, and themes with zero console errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Git: The Biggest Project in History" }),
    ).toBeVisible();

    const terminalInput = page.locator("#git-terminal-input");
    await expect(terminalInput).toBeVisible();

    await terminalInput.fill("git push --force-with-lease");
    await expect(page.getByLabel("Live command and flag dissector")).toContainText(
      "--force-with-lease",
    );

    await terminalInput.fill("git add -p alignment.ts");
    await terminalInput.press("Enter");
    await expect(page.getByText(/Interactive Patch Staging/)).toBeVisible();
    await page.getByRole("button", { name: "Stage Selected Hunks" }).click();

    await terminalInput.fill('git commit -m "feat: calibrate alignment threshold"');
    await terminalInput.press("Enter");

    await expect(page.getByText(/INCIDENT RESOLVED/)).toBeVisible();
    await page.screenshot({ path: "test-results/qa-ch01-victory.png" });
    await page.getByRole("button", { name: "Next Incident ->" }).click();
    await expect(page.getByText(/Ch\. 2: The Sacred Trunk/)).toBeVisible();

    await page.getByRole("button", { name: /Chapters/ }).click();
    await page.getByRole("button", { name: /04\. Conflicting Visions of Humanity/ }).click();
    await expect(page.getByText(/Ch\. 4: Conflicting Visions of Humanity/)).toBeVisible();

    await terminalInput.fill("git merge feat/sovereign-tier");
    await terminalInput.press("Enter");
    await expect(page.getByText("Merge Conflict Resolver")).toBeVisible();
    await page.screenshot({ path: "test-results/qa-ch04-conflict.png" });
    await page.getByRole("button", { name: "Keep Both" }).click();
    await page.getByRole("button", { name: "Save Resolved File" }).click();

    await terminalInput.fill("git add pricing.ts");
    await terminalInput.press("Enter");
    await terminalInput.fill('git commit -m "merge: sovereign tier + audit"');
    await terminalInput.press("Enter");
    await expect(page.getByText(/INCIDENT RESOLVED/)).toBeVisible();
    await page.getByRole("button", { name: "Inspect DAG" }).click();

    await page.getByRole("button", { name: /Chapters/ }).click();
    await page.getByRole("button", { name: /10\. Forensic Audit & Autosquash/ }).click();
    await terminalInput.fill("git rebase -i --autosquash main");
    await terminalInput.press("Enter");
    await expect(page.getByText(/Interactive Rebase Plan/)).toBeVisible();
    await page.screenshot({ path: "test-results/qa-ch10-rebase.png" });

    const selects = page.locator("select");
    const count = await selects.count();
    for (let i = 0; i < count; i++) {
      const label = await selects.nth(i).getAttribute("aria-label");
      const rowText = (await selects.nth(i).locator("..").textContent()) ?? "";
      if (label && rowText.includes("DO NOT MERGE")) {
        await selects.nth(i).selectOption("drop");
      }
    }
    await page.getByRole("button", { name: "Execute Rebase Plan" }).click();
    await expect(page.getByText(/INCIDENT RESOLVED/)).toBeVisible();
    await page.getByRole("button", { name: "Inspect DAG" }).click();

    await page.getByRole("button", { name: "Field Manual" }).click();
    await page.getByPlaceholder(/Search e\.g\./).fill("filter-repo");
    await expect(page.getByText("git filter-repo", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    const themeSwitch = page.getByRole("switch", { name: "Blueprint Light" });
    await themeSwitch.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "blueprint");
    await page.waitForTimeout(200);
    await page.screenshot({ path: "test-results/qa-blueprint-light.png" });

    await themeSwitch.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "war-room");
    await page.waitForTimeout(200);
    await page.screenshot({ path: "test-results/qa-war-room-dark.png" });

    expect(errors).toEqual([]);
  });

  test("renders cleanly at smaller tablet viewport without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Graph + Terminal" })).toBeVisible();
    await page.getByRole("button", { name: "Briefing + Files" }).click();
    await expect(page.getByText(/Ch\. 1: Day One at One Heavig Way/)).toBeVisible();
    await page.screenshot({ path: "test-results/qa-tablet-768.png" });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
