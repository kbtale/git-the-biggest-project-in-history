import { describe, expect, it } from "vitest";
import { detectGitDisaster, isDisasterResolved } from "./disaster-detector";
import { createBaseRepoState, createCommitObject, setBranchTip } from "./repo-helpers";
import type { ExecutionResult } from "./types";

function makeResult(
  overrides: Partial<ExecutionResult>,
  state = createBaseRepoState(),
): ExecutionResult {
  return {
    nextState: state,
    lines: [],
    exitCode: 0,
    events: [],
    ...overrides,
  };
}

describe("git disaster detector", () => {
  it("detects hard resets, force pushes, detached commits, force deletes, and conflicts", () => {
    const prev = createBaseRepoState();
    const next = createBaseRepoState();
    const prevHash = prev.branches.main ?? "";
    const second = createCommitObject(next, {
      parents: [prevHash],
      tree: { "a.ts": "1" },
      message: "feat: move",
    }).hash;
    setBranchTip(next, "main", second);

    const resetAlert = detectGitDisaster(
      prev,
      next,
      "git reset --hard HEAD~1",
      makeResult({}, next),
    );
    expect(resetAlert?.kind).toBe("hard-reset-loss");
    if (resetAlert) {
      expect(isDisasterResolved(resetAlert, "git reflog", next, 0)).toBe(true);
    }

    const pushAlert = detectGitDisaster(
      prev,
      prev,
      "git push --force origin main",
      makeResult({}, prev),
    );
    expect(pushAlert?.kind).toBe("force-push-main");
    if (pushAlert) {
      expect(isDisasterResolved(pushAlert, "git revert HEAD", prev, 0)).toBe(true);
    }

    const detachedAlert = detectGitDisaster(
      prev,
      next,
      'git commit -m "oops"',
      makeResult(
        { events: [{ type: "commit-created", hash: second, parents: [prevHash], branch: null }] },
        next,
      ),
    );
    expect(detachedAlert?.kind).toBe("detached-head-commit");
    if (detachedAlert) {
      expect(isDisasterResolved(detachedAlert, "git switch -c rescue-work", next, 0)).toBe(true);
    }

    const deleteAlert = detectGitDisaster(
      prev,
      next,
      "git branch -D feat/wip",
      makeResult({ events: [{ type: "branch-deleted", name: "feat/wip" }] }, next),
    );
    expect(deleteAlert?.kind).toBe("branch-deleted");

    const conflictAlert = detectGitDisaster(
      prev,
      next,
      "git merge feat/x",
      makeResult(
        { exitCode: 1, events: [{ type: "conflict-triggered", paths: ["pricing.ts"] }] },
        next,
      ),
    );
    expect(conflictAlert?.kind).toBe("merge-conflict");
    if (conflictAlert) {
      expect(isDisasterResolved(conflictAlert, "git merge --abort", prev, 0)).toBe(true);
      expect(isDisasterResolved(conflictAlert, "git commit", prev, 0)).toBe(true);
    }

    expect(detectGitDisaster(prev, prev, "git status", makeResult({}, prev))).toBeNull();
  });
});
