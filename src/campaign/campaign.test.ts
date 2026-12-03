import { describe, expect, it } from "vitest";
import {
  applyConflictResolution,
  applyInteractiveRebasePlan,
  applyPatchHunkSelection,
  executeCommand,
} from "../engine/executor";
import type { RepoState } from "../engine/types";
import {
  ALL_MISSIONS,
  calculateParRating,
  getMissionById,
  type MissionDefinition,
  SANDBOX_PRESETS,
} from "./index";

function requireMission(id: string): MissionDefinition {
  const mission = getMissionById(id);
  if (!mission) {
    throw new Error(`Missing mission '${id}'`);
  }
  return mission;
}

function runCommands(initial: RepoState, commands: string[]): RepoState {
  let state = initial;
  for (const cmd of commands) {
    const res = executeCommand(state, cmd);
    expect(
      res.exitCode,
      `Failed command '${cmd}': ${res.lines.map((l) => l.text).join("\n")}`,
    ).toBe(0);
    state = res.nextState;
  }
  return state;
}

describe("Heavig Corp 16-chapter campaign end-to-end solvability", () => {
  it("contains 16 uniquely numbered chapters that all start incomplete", () => {
    expect(ALL_MISSIONS.length).toBe(16);
    expect(SANDBOX_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < ALL_MISSIONS.length; i++) {
      const m = ALL_MISSIONS[i];
      expect(m?.chapterNumber).toBe(i + 1);
      if (!m) continue;
      const initial = m.setup();
      expect(m.validate(initial, []).complete, `${m.id} should not start solved`).toBe(false);
    }
    expect(calculateParRating(2, 3).stars).toBe(3);
    expect(calculateParRating(5, 3).stars).toBe(2);
    expect(calculateParRating(8, 3).stars).toBe(1);
  });

  it("solves Act I (Chapters 1 to 3)", () => {
    const m1 = requireMission("ch-01-day-one");
    let s1 = m1.setup();
    const p1 = executeCommand(s1, "git add -p alignment.ts");
    expect(p1.uiAction?.type).toBe("open-patch-stager");
    if (p1.uiAction?.type === "open-patch-stager") {
      s1 = applyPatchHunkSelection(s1, "alignment.ts", [
        p1.uiAction.hunks[0]?.id ?? "hunk-1",
      ]).nextState;
    }
    s1 = runCommands(s1, ['git commit -m "feat: raise alignment threshold"']);
    expect(m1.validate(s1, []).complete).toBe(true);

    const m2 = requireMission("ch-02-sacred-trunk");
    const s2 = runCommands(m2.setup(), [
      "git switch -c fix/ethics-banner",
      "git clean -fd",
      "git add banner.ts",
      'git commit -s -m "fix: calibrated banner"',
    ]);
    expect(m2.validate(s2, []).complete).toBe(true);

    const m3 = requireMission("ch-03-frictionless-alignment");
    const s3 = runCommands(m3.setup(), [
      "git switch main",
      "git merge --no-ff fix/ethics-banner",
      "git branch -d fix/ethics-banner",
      'git tag -a v0.1-alpha -m "Alpha release"',
    ]);
    expect(m3.validate(s3, []).complete).toBe(true);
  });

  it("solves Act II (Chapters 4 to 7)", () => {
    const m4 = requireMission("ch-04-conflicting-visions");
    let s4 = m4.setup();
    const conflict4 = executeCommand(s4, "git merge feat/sovereign-tier");
    expect(conflict4.exitCode).toBe(1);
    s4 = applyConflictResolution(
      conflict4.nextState,
      "pricing.ts",
      "export const AUDIT_LOG = true;\nexport const SOVEREIGN_PRICE = 9900;\n",
    ).nextState;
    s4 = runCommands(s4, ["git add pricing.ts", 'git commit -m "merge: sovereign + audit"']);
    expect(m4.validate(s4, []).complete).toBe(true);

    const m5 = requireMission("ch-05-pivot-before-lunch");
    const s5 = runCommands(m5.setup(), [
      'git stash push -u -m "wip schema"',
      "git switch main",
      'echo "PROVIDENCE is inevitable." > README.md',
      "git add README.md",
      'git commit -m "docs: mark inevitable"',
      "git switch -",
      "git stash pop",
    ]);
    expect(m5.validate(s5, []).complete).toBe(true);

    const m6 = requireMission("ch-06-plucking-the-needle");
    let s6 = m6.setup();
    const pickaxe = executeCommand(s6, 'git log --all -S "OOM_GUARD" --oneline');
    const targetHash = pickaxe.lines[0]?.text.split(" ")[0] ?? "";
    expect(targetHash).toHaveLength(7);
    s6 = runCommands(s6, [`git cherry-pick -x ${targetHash}`]);
    expect(m6.validate(s6, []).complete).toBe(true);

    const m7 = requireMission("ch-07-keynote-merge");
    const s7 = runCommands(m7.setup(), ["git revert -m 1 HEAD", "git push"]);
    expect(m7.validate(s7, []).complete).toBe(true);
  });

  it("solves Act III (Chapters 8 to 11)", () => {
    const m8 = requireMission("ch-08-selective-amnesia");
    const s8 = runCommands(m8.setup(), [
      "git reset --soft HEAD~2",
      "git rm --cached .env.local",
      "git rm debug.ts",
      'git commit -m "feat: clean passkey auth"',
    ]);
    expect(m8.validate(s8, []).complete).toBe(true);

    const m9 = requireMission("ch-09-straightening-timeline");
    const s9 = runCommands(m9.setup(), ["git fetch --prune", "git rebase --autostash origin/main"]);
    expect(m9.validate(s9, []).complete).toBe(true);

    const m10 = requireMission("ch-10-forensic-autosquash");
    let s10 = m10.setup();
    const opened = executeCommand(s10, "git rebase -i --autosquash main");
    expect(opened.uiAction?.type).toBe("open-rebase-editor");
    if (opened.uiAction?.type === "open-rebase-editor") {
      const plan = opened.uiAction.items.map((item) =>
        item.message.includes("DO NOT MERGE") ? { ...item, action: "drop" as const } : item,
      );
      const applied = applyInteractiveRebasePlan(opened.nextState, plan);
      expect(applied.exitCode).toBe(0);
      s10 = applied.nextState;
    }
    expect(m10.validate(s10, []).complete).toBe(true);

    const m11 = requireMission("ch-11-32-commits");
    let s11 = runCommands(m11.setup(), ["git bisect start HEAD v0.9"]);
    const bisected = executeCommand(s11, "git bisect run test");
    expect(bisected.exitCode).toBe(0);
    const culpritLine =
      bisected.lines.find((l) => l.text.includes("is the first bad commit"))?.text ?? "";
    const culpritHash = culpritLine.split(" ")[0] ?? "";
    s11 = runCommands(bisected.nextState, ["git bisect reset", `git tag culprit ${culpritHash}`]);
    expect(m11.validate(s11, []).complete).toBe(true);
  });

  it("solves Act IV Final Bosses (Chapters 12 to 16)", () => {
    const m12 = requireMission("ch-12-airport-wifi");
    const s12 = runCommands(m12.setup(), [
      "git reset --hard HEAD@{1}",
      "git push --force-with-lease origin feat/ethics-engine",
    ]);
    expect(m12.validate(s12, []).complete).toBe(true);

    const m13 = requireMission("ch-13-organ-transplant");
    const s13 = runCommands(m13.setup(), [
      "git rebase --onto main feat/abandoned-metaverse feat/neural-cache",
    ]);
    expect(m13.validate(s13, []).complete).toBe(true);

    const m14 = requireMission("ch-14-two-places-at-once");
    const s14 = runCommands(m14.setup(), [
      "git worktree add -b hotfix/ssl ../hotfix main",
      "cd ../hotfix",
      'echo "CERT_YEAR=2027" > ssl.conf',
      "git add ssl.conf",
      'git commit -m "fix: rotate SSL cert"',
      "cd /repo/providence-365",
      "git worktree remove ../hotfix",
    ]);
    expect(m14.validate(s14, []).complete).toBe(true);

    const m15 = requireMission("ch-15-groundhog-day");
    let s15 = runCommands(m15.setup(), ["git config rerere.enabled true"]);
    const conflict15 = executeCommand(s15, "git merge feat/alignment-v2");
    expect(conflict15.exitCode).toBe(1);
    s15 = applyConflictResolution(
      conflict15.nextState,
      "policy.ts",
      "export const UNIFIED_POLICY = true;\n",
    ).nextState;
    s15 = runCommands(s15, ["git add policy.ts", 'git commit -m "merge: unified policy"']);
    expect(m15.validate(s15, []).complete).toBe(true);

    const m16 = requireMission("ch-16-scorched-earth");
    const s16 = runCommands(m16.setup(), [
      "git filter-repo --path training_data_leaked_keys.csv --invert-paths",
      "git push --force-with-lease origin main",
    ]);
    expect(m16.validate(s16, []).complete).toBe(true);
  });
});
