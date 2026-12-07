import { describe, expect, it } from "vitest";
import { applyConflictResolution, applyInteractiveRebasePlan, executeCommand } from "./executor";
import {
  createBaseRepoState,
  createCommitObject,
  getActiveWorktree,
  getAncestorsSet,
  getHeadCommitHash,
  isAncestor,
  setBranchTip,
} from "./repo-helpers";
import type { RebaseTodoItem, RepoState } from "./types";

function runAll(initial: RepoState, commands: string[]): RepoState {
  let state = initial;
  for (const cmd of commands) {
    const res = executeCommand(state, cmd);
    expect(res.exitCode, `Command failed: ${cmd}\n${res.lines.map((l) => l.text).join("\n")}`).toBe(
      0,
    );
    state = res.nextState;
  }
  return state;
}

describe("reset, rebase, interactive rebase --autosquash, and rebase --onto", () => {
  it("distinguishes reset --soft, --mixed, and --hard", () => {
    let repo = createBaseRepoState({ initialFiles: { "auth.ts": "v1\n" } });
    repo = runAll(repo, [
      'echo "v2" > auth.ts',
      "git add auth.ts",
      'git commit -m "feat: v2"',
      'echo "v3" > auth.ts',
      "git add auth.ts",
      'git commit -m "feat: v3"',
    ]);

    const soft = executeCommand(repo, "git reset --soft HEAD~1");
    expect(soft.exitCode).toBe(0);
    expect(getActiveWorktree(soft.nextState).index["auth.ts"]).toEqual({
      mode: "normal",
      content: "v3\n",
    });

    const mixed = executeCommand(repo, "git reset --mixed HEAD~1");
    expect(getActiveWorktree(mixed.nextState).index["auth.ts"]).toEqual({
      mode: "normal",
      content: "v2\n",
    });
    expect(getActiveWorktree(mixed.nextState).workingTree["auth.ts"]).toBe("v3\n");

    const hard = executeCommand(repo, "git reset --hard HEAD~1");
    expect(getActiveWorktree(hard.nextState).workingTree["auth.ts"]).toBe("v2\n");
  });

  it("executes interactive rebase -i --autosquash with fixup, reword, and drop", () => {
    let repo = createBaseRepoState({ initialFiles: { "tax.ts": "rate=0\n" } });
    repo = runAll(repo, [
      "git switch -c feat/checkout",
      'echo "rate=5" > tax.ts',
      "git add tax.ts",
      'git commit -m "feat: tax calc"',
      'echo "debug=true" > debug.tmp',
      "git add debug.tmp",
      'git commit -m "DO NOT MERGE debug"',
      'echo "rate=7" > tax.ts',
      "git add tax.ts",
      "git commit --fixup=HEAD~1",
    ]);

    const opened = executeCommand(repo, "git rebase -i --autosquash main");
    expect(opened.exitCode).toBe(0);
    expect(opened.uiAction?.type).toBe("open-rebase-editor");
    if (opened.uiAction?.type === "open-rebase-editor") {
      const plan: RebaseTodoItem[] = opened.uiAction.items.map((item) =>
        item.message.includes("DO NOT MERGE") ? { ...item, action: "drop" } : item,
      );
      expect(plan[1]?.action).toBe("fixup");
      const applied = applyInteractiveRebasePlan(opened.nextState, plan);
      expect(applied.exitCode).toBe(0);
      const finalTip = applied.nextState.commits[getHeadCommitHash(applied.nextState) ?? ""];
      expect(finalTip?.tree["tax.ts"]).toBe("rate=7\n");
      expect(finalTip?.tree["debug.tmp"]).toBeUndefined();
      expect(finalTip?.parents[0]).toBe(applied.nextState.branches.main);
    }
  });

  it("transplants commits cleanly with git rebase --onto", () => {
    let repo = createBaseRepoState({ initialFiles: { "base.ts": "base\n" } });
    repo = runAll(repo, [
      "git switch -c feat/abandoned",
      'echo "metaverse" > vr.ts',
      "git add vr.ts",
      'git commit -m "feat: metaverse"',
      "git switch -c feat/neural-cache",
      'echo "cache=1" > cache.ts',
      "git add cache.ts",
      'git commit -m "feat: neural cache"',
    ]);

    repo = runAll(repo, ["git rebase --onto main feat/abandoned feat/neural-cache"]);
    const tipHash = repo.branches["feat/neural-cache"] ?? "";
    const tip = repo.commits[tipHash];
    expect(tip?.parents[0]).toBe(repo.branches.main);
    expect(tip?.tree["cache.ts"]).toBe("cache=1\n");
    expect(tip?.tree["vr.ts"]).toBeUndefined();
  });
});

describe("reflog recovery, force-with-lease, and remote sync", () => {
  it("recovers lost commits via reflog and enforces --force-with-lease policy", () => {
    let repo = createBaseRepoState({ initialFiles: { "pay.ts": "v0\n" } });
    repo.forbidUnsafeForcePush = true;
    repo = runAll(repo, [
      "git switch -c feat/payments",
      'echo "v1" > pay.ts',
      "git add pay.ts",
      'git commit -m "feat: payment 1"',
      'echo "v2" > pay.ts',
      "git add pay.ts",
      'git commit -m "feat: payment 2"',
      "git push -u origin feat/payments",
    ]);
    const lostTip = getHeadCommitHash(repo) ?? "";

    repo = runAll(repo, ["git reset --hard HEAD~2"]);
    expect(getHeadCommitHash(repo)).not.toBe(lostTip);

    const reflog = executeCommand(repo, "git reflog");
    expect(reflog.lines.some((l) => l.text.includes(lostTip))).toBe(true);

    repo = runAll(repo, ["git reset --hard HEAD@{1}"]);
    expect(getHeadCommitHash(repo)).toBe(lostTip);

    repo = runAll(repo, [
      'echo "v2-clean" > pay.ts',
      "git add pay.ts",
      'git commit --amend -m "feat: payment 2 clean"',
    ]);

    const rawForce = executeCommand(repo, "git push --force origin feat/payments");
    expect(rawForce.exitCode).toBe(1);
    expect(rawForce.lines[0]?.text).toContain("PROVIDENCE-GATE");

    const safeForce = executeCommand(
      repo,
      "git push --force-with-lease --force-if-includes origin feat/payments",
    );
    expect(safeForce.exitCode).toBe(0);
    expect(safeForce.nextState.remotes.origin?.branches["feat/payments"]).toBe(
      getHeadCommitHash(safeForce.nextState),
    );
  });
});

describe("bisect, worktree, rerere, and filter-repo", () => {
  it("finds the exact first bad commit across 32 commits with git bisect run test", () => {
    const repo = createBaseRepoState({ initialFiles: { "engine.ts": "v=0\n" } });
    const rootHash = getHeadCommitHash(repo) ?? "";
    repo.tags["v0.9"] = { name: "v0.9", target: rootHash, annotated: false };

    let prev = rootHash;
    let culpritHash = "";
    for (let i = 1; i <= 32; i++) {
      let status: "pass" | "fail" | "skip" = "pass";
      if (i === 18) status = "skip";
      else if (i >= 19) status = "fail";
      const commit = createCommitObject(repo, {
        parents: [prev],
        tree: { "engine.ts": `v=${i}\n` },
        message: `chore: step ${i}`,
        testStatus: status,
      });
      if (i === 19) culpritHash = commit.hash;
      prev = commit.hash;
    }
    setBranchTip(repo, "main", prev);

    const started = executeCommand(repo, "git bisect start HEAD v0.9");
    expect(started.exitCode).toBe(0);
    const ran = executeCommand(started.nextState, "git bisect run test");
    expect(ran.exitCode).toBe(0);
    expect(ran.lines.some((l) => l.text.includes(`${culpritHash} is the first bad commit`))).toBe(
      true,
    );

    const reset = executeCommand(ran.nextState, "git bisect reset");
    expect(reset.exitCode).toBe(0);
    expect(reset.nextState.bisect).toBeNull();
    expect(getHeadCommitHash(reset.nextState)).toBe(prev);
  });

  it("isolates hotfixes in a linked worktree without disturbing dirty main workspace", () => {
    let repo = createBaseRepoState({ initialFiles: { "ssl.ts": "cert=old\n", "wip.ts": "a\n" } });
    repo = runAll(repo, ['echo "dirty wip" > wip.ts']);

    repo = runAll(repo, [
      "git worktree add -b hotfix/ssl ../hotfix main",
      "cd ../hotfix",
      'echo "cert=new" > ssl.ts',
      "git add ssl.ts",
      'git commit -m "fix: rotate ssl cert"',
      "cd /repo/providence-365",
    ]);

    expect(getActiveWorktree(repo).workingTree["wip.ts"]).toBe("dirty wip\n");
    const hotfixTip = repo.commits[repo.branches["hotfix/ssl"] ?? ""];
    expect(hotfixTip?.tree["ssl.ts"]).toBe("cert=new\n");

    repo = runAll(repo, ["git worktree remove ../hotfix"]);
    expect(Object.keys(repo.worktrees)).toEqual(["main"]);
  });

  it("records and replays conflict resolution when rerere.enabled is true", () => {
    let repo = createBaseRepoState({ initialFiles: { "policy.ts": "mode = base\n" } });
    repo = runAll(repo, [
      "git config rerere.enabled true",
      "git switch -c feat/a",
      'echo "mode = a" > policy.ts',
      "git add policy.ts",
      'git commit -m "feat: mode a"',
      "git switch main",
      'echo "mode = main" > policy.ts',
      "git add policy.ts",
      'git commit -m "chore: mode main"',
    ]);

    const firstConflict = executeCommand(repo, "git merge feat/a");
    expect(firstConflict.exitCode).toBe(1);
    const resolved = applyConflictResolution(
      firstConflict.nextState,
      "policy.ts",
      "mode = unified\n",
    );
    const staged = executeCommand(resolved.nextState, "git add policy.ts");
    expect(staged.lines.some((l) => l.text.includes("Recorded resolution"))).toBe(true);

    const aborted = executeCommand(staged.nextState, "git merge --abort");
    const secondConflict = executeCommand(aborted.nextState, "git merge feat/a");
    expect(secondConflict.lines.some((l) => l.text.includes("using previous resolution"))).toBe(
      true,
    );
    expect(getActiveWorktree(secondConflict.nextState).workingTree["policy.ts"]).toBe(
      "mode = unified\n",
    );
  });

  it("purges leaked files across every commit in DAG via git filter-repo", () => {
    let repo = createBaseRepoState({ initialFiles: { "app.ts": "ok\n" } });
    repo = runAll(repo, [
      'echo "LIVE_STRIPE_KEY=sk_live_secret" > leaked.csv',
      "git add leaked.csv",
      'git commit -m "oops: commit keys"',
      'echo "ok-v2" > app.ts',
      "git add app.ts",
      'git commit -m "feat: keep app changes"',
      "git rm leaked.csv",
      'git commit -m "chore: delete file only at tip"',
    ]);

    const oldMain = repo.branches.main ?? "";
    const rewritten = executeCommand(repo, "git filter-repo --path leaked.csv --invert-paths");
    expect(rewritten.exitCode).toBe(0);
    const newMain = rewritten.nextState.branches.main ?? "";
    expect(newMain).not.toBe(oldMain);

    const ancestors = getAncestorsSet(rewritten.nextState, newMain);
    expect(ancestors.size).toBe(4);
    for (const hash of ancestors) {
      expect(rewritten.nextState.commits[hash]?.tree["leaked.csv"]).toBeUndefined();
    }
    expect(rewritten.nextState.commits[newMain]?.tree["app.ts"]).toBe("ok-v2\n");
    expect(isAncestor(rewritten.nextState, oldMain, newMain)).toBe(false);
  });
});
