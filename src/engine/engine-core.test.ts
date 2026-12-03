import { describe, expect, it } from "vitest";
import {
  applyConflictResolution,
  applyPatchHunkSelection,
  executeCommand,
  getAutocompleteSuggestions,
} from "./executor";
import { dissectCommand, parseCommandLine } from "./parser";
import {
  createBaseRepoState,
  getActiveWorktree,
  getHeadCommitHash,
  resolveRevision,
} from "./repo-helpers";
import type { RepoState } from "./types";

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

describe("CLI parser and live dissector", () => {
  it("parses bundled short flags, long equals flags, quotes, and pathspecs", () => {
    const parsed = parseCommandLine('git commit -sam "feat: launch consciousness" -- src/a.ts');
    expect(parsed).not.toBeNull();
    expect(parsed?.subcommand).toBe("commit");
    expect(parsed?.flags.signoff).toBe(true);
    expect(parsed?.flags.all).toBe(true);
    expect(parsed?.flags.message).toBe("feat: launch consciousness");
    expect(parsed?.pathspecs).toEqual(["src/a.ts"]);

    const dissected = dissectCommand("git push --force-with-lease origin feat/soul");
    expect(dissected.map((d) => d.kind)).toEqual(["program", "subcommand", "flag", "ref", "ref"]);
    expect(dissected[2]?.summary).toContain("force-push");
  });

  it("supports git --help and autocomplete suggestions", () => {
    const repo = createBaseRepoState();
    const help = executeCommand(repo, "git merge --help");
    expect(help.exitCode).toBe(0);
    expect(help.lines.some((l) => l.text.includes("--no-ff"))).toBe(true);

    const suggestions = getAutocompleteSuggestions(repo, "git commit --am");
    expect(suggestions.some((s) => s.value === "--amend")).toBe(true);
  });
});

describe("staging, patch hunks, committing, clean, and restore", () => {
  it("stages individual hunks with add -p and supports commit --amend --no-edit", () => {
    let repo = createBaseRepoState({
      initialFiles: {
        "config.ts": "line1\nline2\nline3\nline4\nline5\nline6\nline7\nline8\n",
      },
    });
    const wt = getActiveWorktree(repo);
    wt.workingTree["config.ts"] =
      "line1-fixed\nline2\nline3\nline4\nline5\nline6\nline7\nline8-debug\n";

    const patchRes = executeCommand(repo, "git add -p config.ts");
    expect(patchRes.uiAction?.type).toBe("open-patch-stager");
    if (patchRes.uiAction?.type === "open-patch-stager") {
      expect(patchRes.uiAction.hunks.length).toBe(2);
      const firstHunkId = patchRes.uiAction.hunks[0]?.id ?? "hunk-1";
      const staged = applyPatchHunkSelection(repo, "config.ts", [firstHunkId]);
      repo = staged.nextState;
    }

    const diffStaged = executeCommand(repo, "git diff --staged");
    expect(diffStaged.lines.some((l) => l.text.includes("+line1-fixed"))).toBe(true);
    expect(diffStaged.lines.some((l) => l.text.includes("+line8-debug"))).toBe(false);

    const committed = executeCommand(repo, 'git commit -s -m "fix: keep only real config"');
    expect(committed.exitCode).toBe(0);
    repo = committed.nextState;
    const tipHash = getHeadCommitHash(repo);
    expect(tipHash).not.toBeNull();
    expect(repo.commits[tipHash ?? ""]?.message).toContain("Signed-off-by:");

    repo = runAll(repo, ["touch extra.txt", "git add extra.txt", "git commit --amend --no-edit"]);
    const amendedHash = getHeadCommitHash(repo);
    expect(amendedHash).not.toBe(tipHash);
    expect(repo.commits[amendedHash ?? ""]?.tree["extra.txt"]).toBe("");
  });

  it("enforces clean -nd preview vs -fd delete and rm --cached + restore --staged", () => {
    let repo = createBaseRepoState({
      initialFiles: { "app.ts": "v1\n", ".env.local": "SECRET=1\n" },
    });
    repo = runAll(repo, ["touch junk.tmp"]);

    expect(executeCommand(repo, "git clean").exitCode).toBe(1);
    const dry = executeCommand(repo, "git clean -nd");
    expect(dry.exitCode).toBe(0);
    expect(getActiveWorktree(dry.nextState).workingTree["junk.tmp"]).toBe("");

    repo = runAll(repo, ["git clean -fd"]);
    expect(getActiveWorktree(repo).workingTree["junk.tmp"]).toBeUndefined();

    repo = runAll(repo, ["git rm --cached .env.local"]);
    expect(getActiveWorktree(repo).workingTree[".env.local"]).toBe("SECRET=1\n");
    expect(getActiveWorktree(repo).index[".env.local"]).toBeUndefined();

    repo = runAll(repo, ["git restore --staged .env.local"]);
    expect(getActiveWorktree(repo).index[".env.local"]).toBeDefined();
  });
});

describe("branching, merging, conflicts, stash, cherry-pick, and revert", () => {
  it("handles fast-forward, --no-ff, 3-way conflict with zdiff3, and merge --abort", () => {
    let repo = createBaseRepoState({
      initialFiles: { "pricing.ts": "tier = bronze\n" },
    });

    repo = runAll(repo, [
      "git switch -c feat/tier",
      'echo "tier = sovereign" > pricing.ts',
      "git add pricing.ts",
      'git commit -m "feat: sovereign tier"',
      "git switch -",
      'echo "tier = enterprise" > pricing.ts',
      "git add pricing.ts",
      'git commit -m "chore: enterprise tier"',
    ]);

    repo.config["merge.conflictstyle"] = "zdiff3";
    const conflict = executeCommand(repo, "git merge feat/tier");
    expect(conflict.exitCode).toBe(1);
    expect(conflict.uiAction?.type).toBe("open-conflict-resolver");
    const conflictedText = getActiveWorktree(conflict.nextState).workingTree["pricing.ts"] ?? "";
    expect(conflictedText).toContain("||||||| base");

    const aborted = executeCommand(conflict.nextState, "git merge --abort");
    expect(aborted.exitCode).toBe(0);
    expect(aborted.nextState.operation.type).toBe("idle");

    const conflict2 = executeCommand(aborted.nextState, "git merge feat/tier");
    const resolved = applyConflictResolution(
      conflict2.nextState,
      "pricing.ts",
      "tier = enterprise + sovereign\n",
    );
    const finalRepo = runAll(resolved.nextState, [
      "git add pricing.ts",
      'git commit -m "merge: combine enterprise and sovereign"',
    ]);
    const tip = finalRepo.commits[getHeadCommitHash(finalRepo) ?? ""];
    expect(tip?.parents.length).toBe(2);
    expect(tip?.tree["pricing.ts"]).toBe("tier = enterprise + sovereign\n");
  });

  it("supports stash push -u -m, cherry-pick -x, and revert -m 1 on merge commits", () => {
    let repo = createBaseRepoState({
      initialFiles: { "core.ts": "ok\n" },
    });

    repo = runAll(repo, [
      "git switch -c feat/wip",
      'echo "wip" > core.ts',
      'echo "schema" > new_schema.sql',
      'git stash push -u -m "wip schema"',
    ]);
    expect(getActiveWorktree(repo).workingTree["new_schema.sql"]).toBeUndefined();
    expect(repo.stash.length).toBe(1);

    repo = runAll(repo, ["git stash pop"]);
    expect(getActiveWorktree(repo).workingTree["new_schema.sql"]).toBe("schema\n");

    let mergeRepo = createBaseRepoState({
      initialFiles: { "telemetry.ts": "enabled = false\n" },
    });
    mergeRepo = runAll(mergeRepo, [
      "git switch -c feat/telemetry",
      'echo "enabled = true" > telemetry.ts',
      "git add telemetry.ts",
      'git commit -m "feat: add telemetry"',
      "git switch main",
      'git merge --no-ff feat/telemetry -m "Merge feat/telemetry"',
    ]);
    const mergeHash = getHeadCommitHash(mergeRepo) ?? "";
    expect(executeCommand(mergeRepo, `git revert ${mergeHash}`).exitCode).toBe(1);
    const reverted = executeCommand(mergeRepo, `git revert -m 1 ${mergeHash}`);
    expect(reverted.exitCode).toBe(0);
    expect(getActiveWorktree(reverted.nextState).workingTree["telemetry.ts"]).toBe(
      "enabled = false\n",
    );

    let pickRepo = createBaseRepoState({ initialFiles: { "mem.ts": "leak=true\n" } });
    pickRepo = runAll(pickRepo, [
      "git switch -c exp/v2",
      'echo "leak=false" > mem.ts',
      "git add mem.ts",
      'git commit -m "fix: patch memory leak"',
    ]);
    const patchHash = getHeadCommitHash(pickRepo) ?? "";
    pickRepo = runAll(pickRepo, ["git switch main", `git cherry-pick -x ${patchHash}`]);
    const newTip = pickRepo.commits[getHeadCommitHash(pickRepo) ?? ""];
    expect(newTip?.message).toContain(`cherry picked from commit ${patchHash}`);
    expect(newTip?.tree["mem.ts"]).toBe("leak=false\n");
  });

  it("supports log -S pickaxe, show <rev>:<path>, blame, grep, and rev-parse", () => {
    let repo = createBaseRepoState({ initialFiles: { "keys.env": "PUBLIC=1\n" } });
    repo = runAll(repo, [
      'echo "LIVE_STRIPE_KEY=sk_live_999" > keys.env',
      "git add keys.env",
      'git commit -m "oops: debug key"',
      'echo "PUBLIC=1" > keys.env',
      "git add keys.env",
      'git commit -m "chore: remove key from tip"',
    ]);

    const pickaxe = executeCommand(repo, 'git log -S "LIVE_STRIPE_KEY" --oneline');
    expect(pickaxe.exitCode).toBe(0);
    expect(pickaxe.lines.length).toBe(2);

    const blob = executeCommand(repo, "git show HEAD~1:keys.env");
    expect(blob.exitCode).toBe(0);
    expect(blob.lines[0]?.text).toBe("LIVE_STRIPE_KEY=sk_live_999");

    const revHash = resolveRevision(repo, "HEAD~1");
    expect(revHash).toBeTruthy();
    const revParse = executeCommand(repo, "git rev-parse --abbrev-ref HEAD");
    expect(revParse.lines[0]?.text).toBe("main");

    const blame = executeCommand(repo, "git blame keys.env");
    expect(blame.exitCode).toBe(0);
    expect(blame.lines[0]?.text).toContain("PUBLIC=1");

    const grep = executeCommand(repo, 'git grep -n "LIVE_STRIPE_KEY" HEAD~1');
    expect(grep.exitCode).toBe(0);
    expect(grep.lines[0]?.text).toContain("HEAD~1:keys.env:1:");
  });
});
