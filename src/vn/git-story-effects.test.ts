import { describe, expect, it } from "vitest";
import { createBaseRepoState, createCommitObject, setBranchTip } from "../engine/repo-helpers";
import { evaluateGitStoryOutcomes } from "./git-story-effects";

describe("git-driven story outcomes", () => {
  it("detects hook bypasses, clean merges, reverts, rebases, and reflog rescues", () => {
    const base = createBaseRepoState({
      initialFiles: {
        "pricing.ts": "export const SOVEREIGN_PRICE = 9900;\nexport const AUDIT_LOG = true;\n",
      },
    });
    const rootHash = base.branches.main ?? "";
    const second = createCommitObject(base, {
      parents: [rootHash],
      tree: { "a.ts": "1" },
      message: "feat: branch",
    }).hash;
    const mergeTip = createCommitObject(base, {
      parents: [rootHash, second],
      tree: {
        "pricing.ts": "export const SOVEREIGN_PRICE = 9900;\nexport const AUDIT_LOG = true;\n",
      },
      message: "merge: clean",
    }).hash;
    setBranchTip(base, "main", mergeTip);

    expect(
      evaluateGitStoryOutcomes("ch-02-sacred-trunk", base, ['git commit -n -m "skip"']).map(
        (o) => o.flag,
      ),
    ).toEqual(["bypassed-gate"]);

    expect(
      evaluateGitStoryOutcomes("ch-03-frictionless-alignment", base, [
        "git merge --no-ff fix/ethics-banner",
      ]).map((o) => o.flag),
    ).toEqual(["clean-merge-purist"]);

    expect(
      evaluateGitStoryOutcomes("ch-04-conflicting-visions", base, []).map((o) => o.flag),
    ).toEqual(["brokered-peace"]);

    expect(
      evaluateGitStoryOutcomes("ch-07-keynote-merge", base, ["git revert -m 1 HEAD"]).map(
        (o) => o.flag,
      ),
    ).toEqual(["clean-revert-hero"]);

    expect(
      evaluateGitStoryOutcomes("ch-10-forensic-autosquash", base, [
        "git rebase -i --autosquash main",
      ]).map((o) => o.flag),
    ).toEqual(["history-surgeon"]);

    expect(
      evaluateGitStoryOutcomes("ch-12-airport-wifi", base, ["git reflog"]).map((o) => o.flag),
    ).toEqual(["reflog-archaeologist"]);

    expect(evaluateGitStoryOutcomes("ch-01-day-one", base, ["git status"])).toEqual([]);
  });
});
