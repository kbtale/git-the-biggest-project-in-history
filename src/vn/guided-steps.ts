import {
  getActiveWorktree,
  getConflictedPaths,
  getHeadCommitHash,
  isAncestor,
} from "../engine/repo-helpers";
import type { CommitNode, RepoState } from "../engine/types";

export interface TerminalGuideStep {
  instruction: string;
  explanation: string;
  commandToType: string;
  isDone: (repo: RepoState, history: string[]) => boolean;
}

const step = (
  instruction: string,
  explanation: string,
  commandToType: string,
  isDone: TerminalGuideStep["isDone"],
): TerminalGuideStep => ({ instruction, explanation, commandToType, isDone });

const headCommit = (repo: RepoState): CommitNode | undefined => {
  const hash = getHeadCommitHash(repo);
  return hash ? repo.commits[hash] : undefined;
};

const isMergeHead = (repo: RepoState): boolean => (headCommit(repo)?.parents.length ?? 0) === 2;

const activeBranch = (repo: RepoState): string | null => {
  const head = getActiveWorktree(repo).head;
  return head.type === "branch" ? head.name : null;
};

const headTree = (repo: RepoState): Record<string, string> => headCommit(repo)?.tree ?? {};

const branchTree = (repo: RepoState, branch: string): Record<string, string> => {
  const hash = repo.branches[branch];
  return hash ? (repo.commits[hash]?.tree ?? {}) : {};
};

const stagedText = (repo: RepoState, path: string): string => {
  const entry = getActiveWorktree(repo).index[path];
  return entry?.mode === "normal" ? entry.content : "";
};

const hasCommitMatching = (repo: RepoState, pattern: RegExp): boolean =>
  Object.values(repo.commits).some((c) => pattern.test(c.message));

const hasCmd = (history: string[], needle: string): boolean =>
  history.some((c) => c.includes(needle));

const REVERT_COMMIT_RE = /revert/i;
const DO_NOT_MERGE_RE = /DO NOT MERGE/i;

export const CHAPTER_GUIDED_STEPS: Record<string, TerminalGuideStep[]> = {
  "ch-01-day-one": [
    step(
      "Pick only the threshold fix inside alignment.ts to save.",
      "'git add' chooses changes to include in your next save. Adding '-p' (patch) lets you pick one change inside a file while leaving your coffee note out.",
      "git add -p alignment.ts",
      (r) => {
        const s = stagedText(r, "alignment.ts");
        return s.includes("0.94") && !s.includes("printer toner");
      },
    ),
    step(
      "Save your chosen change into project history with a short label.",
      "'git commit' saves everything you staged as a permanent snapshot. The '-m' flag attaches a short message explaining what you changed.",
      'git commit -m "feat: calibrate threshold"',
      (r) => (headTree(r)["alignment.ts"] ?? "").includes("0.94"),
    ),
  ],
  "ch-02-sacred-trunk": [
    step(
      "Create and switch to a new branch for your hotfix.",
      "Never edit 'main' directly during a lockdown. 'git switch -c' creates a safe side-branch and moves you onto it in one step.",
      "git switch -c feat/hotfix-auth",
      (r) => activeBranch(r) === "feat/hotfix-auth",
    ),
    step(
      "Delete the untracked temporary file cluttering the folder.",
      "'git clean' removes untracked files Git doesn't know about. '-f' confirms deletion and '-d' also removes untracked folders.",
      "git clean -fd",
      (r) => !("scratch.tmp" in getActiveWorktree(r).workingTree),
    ),
    step(
      "Stage auth.ts so it is ready to be saved.",
      "'git add <file>' marks a modified file to be included in your next commit.",
      "git add auth.ts",
      (r) =>
        stagedText(r, "auth.ts").includes("requireMfa = true") ||
        (headTree(r)["auth.ts"] ?? "").includes("requireMfa = true"),
    ),
    step(
      "Commit your fix with a compliance sign-off line.",
      "Adding '-s' (--signoff) appends a 'Signed-off-by:' line to your commit message, which corporate CI requires.",
      'git commit -s -m "fix: enforce mfa"',
      (r) => Boolean(headCommit(r)?.message.includes("Signed-off-by:")),
    ),
  ],
  "ch-03-frictionless-alignment": [
    step(
      "Merge feat/demo-banner into main while keeping a clear merge commit.",
      "Normally Git fast-forwards without a merge node. Adding '--no-ff' forces a real merge commit so the team can see when the feature landed.",
      'git merge --no-ff feat/demo-banner -m "merge: launch banner"',
      isMergeHead,
    ),
    step(
      "Stamp the release with an annotated version tag.",
      "'git tag -a' creates an official annotated tag (with author, date, and note) pointing to this exact commit.",
      'git tag -a v1.0.0 -m "Q4 Keynote Release"',
      (r) => Boolean(r.tags["v1.0.0"]?.annotated),
    ),
  ],
  "ch-04-conflicting-visions": [
    step(
      "Start merging feat/sovereign-tier into main.",
      "Both branches edited pricing.ts, so Git will pause and open the conflict resolver where you can keep both changes.",
      "git merge feat/sovereign-tier",
      (r, h) => hasCmd(h, "merge") || (headTree(r)["pricing.ts"] ?? "").includes("SOVEREIGN"),
    ),
    step(
      "Mark pricing.ts as resolved after saving the combined file.",
      "Running 'git add' on a conflicted file tells Git you have finished resolving the conflict.",
      "git add pricing.ts",
      (r, h) => hasCmd(h, "merge") && getConflictedPaths(r).length === 0,
    ),
    step(
      "Finish the merge by creating the merge commit.",
      "Once conflicts are staged, 'git commit' completes the merge and joins both histories.",
      'git commit -m "merge: sovereign tier and audit"',
      isMergeHead,
    ),
  ],
  "ch-05-pivot-before-lunch": [
    step(
      "Shelve your unfinished work and new draft file safely.",
      "'git stash push' hides uncommitted edits temporarily. '-u' includes brand-new untracked files, and '-m' adds a note so you remember what it is.",
      'git stash push -u -m "wip dashboard"',
      (r, h) => r.stash.length > 0 || hasCmd(h, "stash"),
    ),
    step(
      "Switch to main to apply the emergency logo fix.",
      "'git switch main' moves your workspace cleanly over to the main branch.",
      "git switch main",
      (r, h) =>
        activeBranch(r) === "main" ||
        (branchTree(r, "main")["brand.css"] ?? "").includes("#0052cc") ||
        hasCmd(h, "switch main"),
    ),
    step(
      "Update brand.css to the required corporate blue color.",
      "Write the new CSS rule into brand.css so it is ready to commit.",
      'echo "accent: #0052cc;" > brand.css',
      (r) =>
        (getActiveWorktree(r).workingTree["brand.css"] ?? "").includes("#0052cc") ||
        (branchTree(r, "main")["brand.css"] ?? "").includes("#0052cc"),
    ),
    step(
      "Stage and commit the logo fix directly on main.",
      "'git commit -am' stages already-tracked modified files ('-a') and commits them with a message ('-m') in one command.",
      'git commit -am "fix: corporate blue"',
      (r) => (branchTree(r, "main")["brand.css"] ?? "").includes("#0052cc"),
    ),
    step(
      "Jump right back to your previous feature branch.",
      "'git switch -' is a shortcut that takes you straight back to the branch you were just on.",
      "git switch -",
      (r) =>
        activeBranch(r) === "feat/dashboard" &&
        (branchTree(r, "main")["brand.css"] ?? "").includes("#0052cc"),
    ),
    step(
      "Restore your shelved work from the stash.",
      "'git stash pop' brings your saved edits and draft file right back and clears the stash entry.",
      "git stash pop",
      (r) =>
        r.stash.length === 0 &&
        "draft_chart.ts" in getActiveWorktree(r).workingTree &&
        activeBranch(r) === "feat/dashboard",
    ),
  ],
  "ch-06-plucking-the-needle": [
    step(
      "Search every branch to find the commit that added 'rateLimitVault'.",
      "'git log --all -S <text> --oneline' searches the entire history across all branches for commits that added or removed that exact code.",
      'git log --all -S "rateLimitVault" --oneline',
      (_r, h) => hasCmd(h, "-S"),
    ),
    step(
      "Copy ONLY that single commit onto main using its short hash.",
      "'git cherry-pick -x <hash>' copies one commit onto your current branch and records which commit it came from.",
      "git cherry-pick -x <hash-from-log>",
      (r) => (headTree(r)["gateway.ts"] ?? "").includes("rateLimitVault"),
    ),
  ],
  "ch-07-keynote-merge": [
    step(
      "Inspect the last commits on main to confirm the bad merge commit.",
      "Public history on main must never be erased. Let's inspect HEAD with 'git log --oneline -n 3'.",
      "git log --oneline -n 3",
      (_r, h) => hasCmd(h, "log") || hasCmd(h, "revert"),
    ),
    step(
      "Undo the bad merge safely with a new revert commit.",
      "Because a merge has two parents, 'git revert -m 1 HEAD' tells Git to keep parent #1 (main) and undo everything brought in by the merged branch.",
      "git revert -m 1 HEAD",
      (r) => hasCommitMatching(r, REVERT_COMMIT_RE),
    ),
  ],
  "ch-08-selective-amnesia": [
    step(
      "Undo the last commit while keeping all its changes staged.",
      "'git reset --soft HEAD~1' moves the branch back one commit without losing any of your code edits.",
      "git reset --soft HEAD~1",
      (r, h) => hasCmd(h, "reset") || !("secrets.env" in headTree(r)),
    ),
    step(
      "Remove secrets.env from staging without deleting the file on disk.",
      "'git rm --cached' stops Git from tracking a file while keeping your local copy safely on your machine.",
      "git rm --cached secrets.env",
      (r) => {
        const wt = getActiveWorktree(r);
        return !("secrets.env" in wt.index) && "secrets.env" in wt.workingTree;
      },
    ),
    step(
      "Re-commit your clean telemetry code without secrets.env.",
      "Save the clean staged changes as your new commit.",
      'git commit -m "feat: add telemetry"',
      (r) => "telemetry.ts" in headTree(r) && !("secrets.env" in headTree(r)),
    ),
  ],
  "ch-09-straightening-timeline": [
    step(
      "Download the latest remote updates and clean up deleted remote branches.",
      "'git fetch --prune' refreshes origin pointers and removes dead remote branches like Clippy.",
      "git fetch --prune",
      (r) => !("feat/clippy-reborn" in (r.remotes.origin?.tracking ?? {})),
    ),
    step(
      "Replay your branch cleanly on top of origin/main without losing notes.md.",
      "'git rebase --autostash origin/main' automatically stashes your uncommitted notes, replays your commits linearly, and restores your notes.",
      "git rebase --autostash origin/main",
      (r) => {
        const head = getHeadCommitHash(r);
        const originMain = r.remotes.origin?.tracking.main;
        return Boolean(head && originMain && isAncestor(r, originMain, head));
      },
    ),
  ],
  "ch-10-forensic-autosquash": [
    step(
      "Open interactive rebase with autosquash to clean up your branch history.",
      "'git rebase -i --autosquash main' automatically lines up fixup commits with their targets. In the popup, set 'DO NOT MERGE debug dump' to 'drop' and click Execute.",
      "git rebase -i --autosquash main",
      (r) => !hasCommitMatching(r, DO_NOT_MERGE_RE),
    ),
  ],
  "ch-11-32-commits": [
    step(
      "Start Git's binary search between known-good tag v0.9 and broken HEAD.",
      "'git bisect start HEAD v0.9' tells Git the current commit is bad and v0.9 was good, cutting 32 commits down to 5 checks.",
      "git bisect start HEAD v0.9",
      (r, h) => r.bisect !== null || hasCmd(h, "bisect start"),
    ),
    step(
      "Let Git run the automated benchmark test on each commit automatically.",
      "'git bisect run test' runs the project's test command at each step and prints the exact first bad commit hash.",
      "git bisect run test",
      (_r, h) => hasCmd(h, "bisect run"),
    ),
    step(
      "Exit bisect mode and return safely to the main branch.",
      "'git bisect reset' ends binary search and puts HEAD back where you started.",
      "git bisect reset",
      (r, h) => hasCmd(h, "bisect run") && r.bisect === null,
    ),
    step(
      "Tag the culprit commit hash that bisect printed.",
      "'git tag culprit <hash>' marks the exact commit responsible for the latency regression.",
      "git tag culprit <bad-hash>",
      (r) => Boolean(r.tags.culprit),
    ),
  ],
  "ch-12-airport-wifi": [
    step(
      "Check Git's local safety log to see the commit before Gavin's hard reset.",
      "'git reflog' records every place HEAD has ever pointed, even commits lost after a hard reset.",
      "git reflog",
      (_r, h) => hasCmd(h, "reflog"),
    ),
    step(
      "Restore the branch back to the commit right before the reset.",
      "'HEAD@{1}' refers to the previous position in the reflog. 'git reset --hard HEAD@{1}' brings the kill-switch commits right back.",
      "git reset --hard HEAD@{1}",
      (r) => "kill_switch.ts" in headTree(r),
    ),
    step(
      "Push the restored branch safely to origin.",
      "'--force-with-lease' updates the remote safely only if nobody else pushed new commits while you were fixing it.",
      "git push --force-with-lease origin feat/ethics-engine",
      (r) => r.remotes.origin?.branches["feat/ethics-engine"] === r.branches["feat/ethics-engine"],
    ),
  ],
  "ch-13-organ-transplant": [
    step(
      "Transplant ONLY feat/neural-cache onto main, leaving the dead metaverse behind.",
      "'git rebase --onto <new-base> <old-base> <branch>' cuts off everything after <old-base> and grafts it cleanly onto <new-base>.",
      "git rebase --onto main feat/abandoned-metaverse feat/neural-cache",
      (r) => {
        const tree = branchTree(r, "feat/neural-cache");
        return "neural_cache.ts" in tree && !("vr_avatars.ts" in tree);
      },
    ),
  ],
  "ch-14-two-places-at-once": [
    step(
      "Create a second linked workspace folder for hotfix/ssl off main.",
      "'git worktree add -b <branch> <path> <base>' checks out a second branch in a separate folder without touching your current uncommitted work.",
      "git worktree add -b hotfix/ssl ../hotfix main",
      (r, h) =>
        Object.values(r.worktrees).some((wt) => wt.path.includes("hotfix")) ||
        hasCmd(h, "worktree add"),
    ),
    step(
      "Move into the new ../hotfix directory.",
      "Use 'cd ../hotfix' so your next edits happen inside the linked hotfix folder.",
      "cd ../hotfix",
      (r, h) => getActiveWorktree(r).path.includes("hotfix") || hasCmd(h, "cd ../hotfix"),
    ),
    step(
      "Update ssl.conf with the renewed 2027 certificate year.",
      "Write CERT_YEAR=2027 to ssl.conf inside the hotfix worktree.",
      'echo "CERT_YEAR=2027" > ssl.conf',
      (r) =>
        (getActiveWorktree(r).workingTree["ssl.conf"] ?? "").includes("2027") ||
        (branchTree(r, "hotfix/ssl")["ssl.conf"] ?? "").includes("2027"),
    ),
    step(
      "Stage ssl.conf in the hotfix worktree.",
      "Run 'git add ssl.conf' so it is ready to commit.",
      "git add ssl.conf",
      (r) =>
        stagedText(r, "ssl.conf").includes("2027") ||
        (branchTree(r, "hotfix/ssl")["ssl.conf"] ?? "").includes("2027"),
    ),
    step(
      "Commit the staged SSL fix.",
      "Save the renewed SSL certificate on hotfix/ssl.",
      'git commit -m "fix: rotate ssl"',
      (r) => (branchTree(r, "hotfix/ssl")["ssl.conf"] ?? "").includes("2027"),
    ),
    step(
      "Return to your primary workspace folder.",
      "Switch back to /repo/providence-365 before deleting the temporary worktree.",
      "cd /repo/providence-365",
      (r) =>
        getActiveWorktree(r).path === "/repo/providence-365" &&
        (branchTree(r, "hotfix/ssl")["ssl.conf"] ?? "").includes("2027"),
    ),
    step(
      "Remove the temporary ../hotfix worktree cleanly.",
      "'git worktree remove ../hotfix' cleans up the linked checkout folder.",
      "git worktree remove ../hotfix",
      (r) =>
        !Object.values(r.worktrees).some((wt) => wt.path.includes("hotfix")) &&
        Boolean(r.branches["hotfix/ssl"]),
    ),
  ],
  "ch-15-groundhog-day": [
    step(
      "Turn on Git's automatic conflict memory (rerere).",
      "'git config rerere.enabled true' tells Git to remember how you solve a conflict so it can auto-solve it next time.",
      "git config rerere.enabled true",
      (r) => r.config["rerere.enabled"] === "true",
    ),
    step(
      "Merge feat/alignment-v2 into main to trigger the conflict.",
      "Resolve policy.ts in the conflict dialog so it contains 'UNIFIED_POLICY = true', then save.",
      "git merge feat/alignment-v2",
      (r, h) => hasCmd(h, "merge") && getConflictedPaths(r).length === 0,
    ),
    step(
      "Stage policy.ts so Git records your conflict resolution in rerere.",
      "'git add policy.ts' marks the conflict resolved and saves the fingerprint.",
      "git add policy.ts",
      (r) => Object.keys(r.rerere).length > 0,
    ),
    step(
      "Complete the merge commit.",
      "Save the resolved merge onto main.",
      'git commit -m "merge: unified policy"',
      isMergeHead,
    ),
  ],
  "ch-16-scorched-earth": [
    step(
      "Erase the leaked keys CSV from EVERY historical commit in the repository.",
      "'git filter-repo --path <file> --invert-paths' rewrites every commit in history to remove that file completely.",
      "git filter-repo --path training_data_leaked_keys.csv --invert-paths",
      (r) => !Object.values(r.commits).some((c) => "training_data_leaked_keys.csv" in c.tree),
    ),
    step(
      "Push the rewritten clean history safely to origin/main.",
      "'git push --force-with-lease origin main' publishes the purged history to the remote safely.",
      "git push --force-with-lease origin main",
      (r) => r.remotes.origin?.branches.main === r.branches.main,
    ),
  ],
};

export function getActiveGuideStep(
  missionId: string,
  repo: RepoState,
  history: string[],
): { step: TerminalGuideStep; index: number; total: number } | null {
  const list = CHAPTER_GUIDED_STEPS[missionId];
  if (!list || list.length === 0) return null;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (item && !item.isDone(repo, history)) {
      return { step: item, index: i + 1, total: list.length };
    }
  }
  const last = list[list.length - 1];
  return last ? { step: last, index: list.length, total: list.length } : null;
}
