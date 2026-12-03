import { getActiveWorktree, getConflictedPaths, getHeadCommitHash } from "../engine/repo-helpers";
import type { RepoState } from "../engine/types";

export interface TerminalGuideStep {
  instruction: string;
  explanation: string;
  commandToType: string;
  isDone: (repo: RepoState, history: string[]) => boolean;
}

function hasCommitMatching(repo: RepoState, pattern: RegExp): boolean {
  return Object.values(repo.commits).some((c) => pattern.test(c.message));
}

function activeBranch(repo: RepoState): string | null {
  const wt = getActiveWorktree(repo);
  return wt.head.type === "branch" ? wt.head.name : null;
}

function activeHeadTree(repo: RepoState): Record<string, string> {
  const headHash = getHeadCommitHash(repo);
  return headHash ? (repo.commits[headHash]?.tree ?? {}) : {};
}

function stagedText(repo: RepoState, path: string): string {
  const entry = getActiveWorktree(repo).index[path];
  return entry?.mode === "normal" ? entry.content : "";
}

function branchTree(repo: RepoState, branch: string): Record<string, string> {
  const hash = repo.branches[branch];
  return hash ? (repo.commits[hash]?.tree ?? {}) : {};
}

export const CHAPTER_GUIDED_STEPS: Record<string, TerminalGuideStep[]> = {
  "ch-01-day-one": [
    {
      instruction: "Pick only the threshold fix inside alignment.ts to save.",
      explanation:
        "'git add' chooses changes to include in your next save. Adding '-p' (patch) lets you pick one change inside a file while leaving your coffee note out.",
      commandToType: "git add -p alignment.ts",
      isDone: (repo) => {
        const staged = stagedText(repo, "alignment.ts");
        return staged.includes("0.94") && !staged.includes("printer toner");
      },
    },
    {
      instruction: "Save your chosen change into project history with a short label.",
      explanation:
        "'git commit' saves everything you staged as a permanent snapshot. The '-m' flag attaches a short message explaining what you changed.",
      commandToType: 'git commit -m "feat: calibrate threshold"',
      isDone: (repo) => (activeHeadTree(repo)["alignment.ts"] ?? "").includes("0.94"),
    },
  ],
  "ch-02-sacred-trunk": [
    {
      instruction: "Create and switch to a new branch for your hotfix.",
      explanation:
        "Never edit 'main' directly during a lockdown. 'git switch -c' creates a safe side-branch and moves you onto it in one step.",
      commandToType: "git switch -c feat/hotfix-auth",
      isDone: (repo) => activeBranch(repo) === "feat/hotfix-auth",
    },
    {
      instruction: "Delete the untracked temporary file cluttering the folder.",
      explanation:
        "'git clean' removes untracked files Git doesn't know about. '-f' confirms deletion and '-d' also removes untracked folders.",
      commandToType: "git clean -fd",
      isDone: (repo) => !("scratch.tmp" in getActiveWorktree(repo).workingTree),
    },
    {
      instruction: "Stage auth.ts so it is ready to be saved.",
      explanation: "'git add <file>' marks a modified file to be included in your next commit.",
      commandToType: "git add auth.ts",
      isDone: (repo) =>
        stagedText(repo, "auth.ts").includes("requireMfa = true") ||
        (activeHeadTree(repo)["auth.ts"] ?? "").includes("requireMfa = true"),
    },
    {
      instruction: "Commit your fix with a compliance sign-off line.",
      explanation:
        "Adding '-s' (--signoff) appends a 'Signed-off-by:' line to your commit message, which corporate CI requires.",
      commandToType: 'git commit -s -m "fix: enforce mfa"',
      isDone: (repo) => {
        const headHash = getHeadCommitHash(repo);
        const head = headHash ? repo.commits[headHash] : undefined;
        return Boolean(head?.message.includes("Signed-off-by:"));
      },
    },
  ],
  "ch-03-frictionless-alignment": [
    {
      instruction: "Merge feat/demo-banner into main while keeping a clear merge commit.",
      explanation:
        "Normally Git fast-forwards without a merge node. Adding '--no-ff' forces a real merge commit so the team can see when the feature landed.",
      commandToType: 'git merge --no-ff feat/demo-banner -m "merge: launch banner"',
      isDone: (repo) => {
        const headHash = getHeadCommitHash(repo);
        const head = headHash ? repo.commits[headHash] : undefined;
        return Boolean(head && head.parents.length === 2);
      },
    },
    {
      instruction: "Stamp the release with an annotated version tag.",
      explanation:
        "'git tag -a' creates an official annotated tag (with author, date, and note) pointing to this exact commit.",
      commandToType: 'git tag -a v1.0.0 -m "Q4 Keynote Release"',
      isDone: (repo) => Boolean(repo.tags["v1.0.0"]?.annotated),
    },
  ],
  "ch-04-conflicting-visions": [
    {
      instruction: "Start merging feat/sovereign-tier into main.",
      explanation:
        "Both branches edited pricing.ts, so Git will pause and open the conflict resolver where you can keep both changes.",
      commandToType: "git merge feat/sovereign-tier",
      isDone: (repo, history) =>
        history.some((c) => c.includes("merge")) ||
        (activeHeadTree(repo)["pricing.ts"] ?? "").includes("SOVEREIGN"),
    },
    {
      instruction: "Mark pricing.ts as resolved after saving the combined file.",
      explanation:
        "Running 'git add' on a conflicted file tells Git you have finished resolving the conflict.",
      commandToType: "git add pricing.ts",
      isDone: (repo, history) =>
        history.some((c) => c.includes("merge")) && getConflictedPaths(repo).length === 0,
    },
    {
      instruction: "Finish the merge by creating the merge commit.",
      explanation:
        "Once conflicts are staged, 'git commit' completes the merge and joins both histories.",
      commandToType: 'git commit -m "merge: sovereign tier and audit"',
      isDone: (repo) => {
        const headHash = getHeadCommitHash(repo);
        const head = headHash ? repo.commits[headHash] : undefined;
        return Boolean(head && head.parents.length === 2);
      },
    },
  ],
  "ch-05-pivot-before-lunch": [
    {
      instruction: "Shelve your unfinished work and new draft file safely.",
      explanation:
        "'git stash push' hides uncommitted edits temporarily. '-u' includes brand-new untracked files, and '-m' adds a note so you remember what it is.",
      commandToType: 'git stash push -u -m "wip dashboard"',
      isDone: (repo, history) => repo.stash.length > 0 || history.some((c) => c.includes("stash")),
    },
    {
      instruction: "Switch to main to apply the emergency logo fix.",
      explanation: "'git switch main' moves your workspace cleanly over to the main branch.",
      commandToType: "git switch main",
      isDone: (repo, history) =>
        activeBranch(repo) === "main" ||
        (branchTree(repo, "main")["brand.css"] ?? "").includes("#0052cc") ||
        history.some((c) => c.includes("switch main")),
    },
    {
      instruction: "Update brand.css to the required corporate blue color.",
      explanation: "Write the new CSS rule into brand.css so it is ready to commit.",
      commandToType: 'echo "accent: #0052cc;" > brand.css',
      isDone: (repo) =>
        (getActiveWorktree(repo).workingTree["brand.css"] ?? "").includes("#0052cc") ||
        (branchTree(repo, "main")["brand.css"] ?? "").includes("#0052cc"),
    },
    {
      instruction: "Stage and commit the logo fix directly on main.",
      explanation:
        "'git commit -am' stages already-tracked modified files ('-a') and commits them with a message ('-m') in one command.",
      commandToType: 'git commit -am "fix: corporate blue"',
      isDone: (repo) => (branchTree(repo, "main")["brand.css"] ?? "").includes("#0052cc"),
    },
    {
      instruction: "Jump right back to your previous feature branch.",
      explanation:
        "'git switch -' is a shortcut that takes you straight back to the branch you were just on.",
      commandToType: "git switch -",
      isDone: (repo) =>
        activeBranch(repo) === "feat/dashboard" &&
        (branchTree(repo, "main")["brand.css"] ?? "").includes("#0052cc"),
    },
    {
      instruction: "Restore your shelved work from the stash.",
      explanation:
        "'git stash pop' brings your saved edits and draft file right back and clears the stash entry.",
      commandToType: "git stash pop",
      isDone: (repo) =>
        repo.stash.length === 0 &&
        "draft_chart.ts" in getActiveWorktree(repo).workingTree &&
        activeBranch(repo) === "feat/dashboard",
    },
  ],
  "ch-06-plucking-the-needle": [
    {
      instruction: "Search every branch to find the commit that added 'rateLimitVault'.",
      explanation:
        "'git log --all -S <text> --oneline' searches the entire history across all branches for commits that added or removed that exact code.",
      commandToType: 'git log --all -S "rateLimitVault" --oneline',
      isDone: (_repo, history) => history.some((c) => c.includes("-S")),
    },
    {
      instruction: "Copy ONLY that single commit onto main using its short hash.",
      explanation:
        "'git cherry-pick -x <hash>' copies one commit onto your current branch and records which commit it came from.",
      commandToType: "git cherry-pick -x <hash-from-log>",
      isDone: (repo) => (activeHeadTree(repo)["gateway.ts"] ?? "").includes("rateLimitVault"),
    },
  ],
  "ch-07-keynote-merge": [
    {
      instruction: "Inspect the last commits on main to confirm the bad merge commit.",
      explanation:
        "Public history on main must never be erased. Let's inspect HEAD with 'git log --oneline -n 3'.",
      commandToType: "git log --oneline -n 3",
      isDone: (_repo, history) => history.some((c) => c.includes("log") || c.includes("revert")),
    },
    {
      instruction: "Undo the bad merge safely with a new revert commit.",
      explanation:
        "Because a merge has two parents, 'git revert -m 1 HEAD' tells Git to keep parent #1 (main) and undo everything brought in by the merged branch.",
      commandToType: "git revert -m 1 HEAD",
      isDone: (repo) => hasCommitMatching(repo, /revert/i),
    },
  ],
  "ch-08-selective-amnesia": [
    {
      instruction: "Undo the last commit while keeping all its changes staged.",
      explanation:
        "'git reset --soft HEAD~1' moves the branch back one commit without losing any of your code edits.",
      commandToType: "git reset --soft HEAD~1",
      isDone: (repo, history) =>
        history.some((c) => c.includes("reset")) || !("secrets.env" in activeHeadTree(repo)),
    },
    {
      instruction: "Remove secrets.env from staging without deleting the file on disk.",
      explanation:
        "'git rm --cached' stops Git from tracking a file while keeping your local copy safely on your machine.",
      commandToType: "git rm --cached secrets.env",
      isDone: (repo) => {
        const wt = getActiveWorktree(repo);
        return !("secrets.env" in wt.index) && "secrets.env" in wt.workingTree;
      },
    },
    {
      instruction: "Re-commit your clean telemetry code without secrets.env.",
      explanation: "Save the clean staged changes as your new commit.",
      commandToType: 'git commit -m "feat: add telemetry"',
      isDone: (repo) => {
        const tree = activeHeadTree(repo);
        return "telemetry.ts" in tree && !("secrets.env" in tree);
      },
    },
  ],
  "ch-09-straightening-timeline": [
    {
      instruction: "Download the latest remote updates and clean up deleted remote branches.",
      explanation:
        "'git fetch --prune' refreshes origin pointers and removes dead remote branches like Clippy.",
      commandToType: "git fetch --prune",
      isDone: (repo) => !("feat/clippy-reborn" in (repo.remotes.origin?.tracking ?? {})),
    },
    {
      instruction: "Replay your branch cleanly on top of origin/main without losing notes.md.",
      explanation:
        "'git rebase --autostash origin/main' automatically stashes your uncommitted notes, replays your commits linearly, and restores your notes.",
      commandToType: "git rebase --autostash origin/main",
      isDone: (repo) => {
        const head = getHeadCommitHash(repo);
        const originMain = repo.remotes.origin?.tracking.main;
        if (!head || !originMain) return false;
        let cur: string | undefined = head;
        while (cur) {
          if (cur === originMain) return true;
          cur = repo.commits[cur]?.parents[0];
        }
        return false;
      },
    },
  ],
  "ch-10-forensic-autosquash": [
    {
      instruction: "Open interactive rebase with autosquash to clean up your branch history.",
      explanation:
        "'git rebase -i --autosquash main' automatically lines up fixup commits with their targets. In the popup, set 'DO NOT MERGE debug dump' to 'drop' and click Execute.",
      commandToType: "git rebase -i --autosquash main",
      isDone: (repo) => !hasCommitMatching(repo, /DO NOT MERGE/i),
    },
  ],
  "ch-11-32-commits": [
    {
      instruction: "Start Git's binary search between known-good tag v0.9 and broken HEAD.",
      explanation:
        "'git bisect start HEAD v0.9' tells Git the current commit is bad and v0.9 was good, cutting 32 commits down to 5 checks.",
      commandToType: "git bisect start HEAD v0.9",
      isDone: (repo, history) =>
        repo.bisect !== null || history.some((c) => c.includes("bisect start")),
    },
    {
      instruction: "Let Git run the automated benchmark test on each commit automatically.",
      explanation:
        "'git bisect run test' runs the project's test command at each step and prints the exact first bad commit hash.",
      commandToType: "git bisect run test",
      isDone: (_repo, history) => history.some((c) => c.includes("bisect run")),
    },
    {
      instruction: "Exit bisect mode and return safely to the main branch.",
      explanation: "'git bisect reset' ends binary search and puts HEAD back where you started.",
      commandToType: "git bisect reset",
      isDone: (repo, history) =>
        history.some((c) => c.includes("bisect run")) && repo.bisect === null,
    },
    {
      instruction: "Tag the culprit commit hash that bisect printed.",
      explanation:
        "'git tag culprit <hash>' marks the exact commit responsible for the latency regression.",
      commandToType: "git tag culprit <bad-hash>",
      isDone: (repo) => Boolean(repo.tags.culprit),
    },
  ],
  "ch-12-airport-wifi": [
    {
      instruction: "Check Git's local safety log to see the commit before Gavin's hard reset.",
      explanation:
        "'git reflog' records every place HEAD has ever pointed, even commits lost after a hard reset.",
      commandToType: "git reflog",
      isDone: (_repo, history) => history.some((c) => c.includes("reflog")),
    },
    {
      instruction: "Restore the branch back to the commit right before the reset.",
      explanation:
        "'HEAD@{1}' refers to the previous position in the reflog. 'git reset --hard HEAD@{1}' brings the kill-switch commits right back.",
      commandToType: "git reset --hard HEAD@{1}",
      isDone: (repo) => "kill_switch.ts" in activeHeadTree(repo),
    },
    {
      instruction: "Push the restored branch safely to origin.",
      explanation:
        "'--force-with-lease' updates the remote safely only if nobody else pushed new commits while you were fixing it.",
      commandToType: "git push --force-with-lease origin feat/ethics-engine",
      isDone: (repo) =>
        repo.remotes.origin?.branches["feat/ethics-engine"] === repo.branches["feat/ethics-engine"],
    },
  ],
  "ch-13-organ-transplant": [
    {
      instruction:
        "Transplant ONLY feat/neural-cache onto main, leaving the dead metaverse behind.",
      explanation:
        "'git rebase --onto <new-base> <old-base> <branch>' cuts off everything after <old-base> and grafts it cleanly onto <new-base>.",
      commandToType: "git rebase --onto main feat/abandoned-metaverse feat/neural-cache",
      isDone: (repo) => {
        const tree = branchTree(repo, "feat/neural-cache");
        return "neural_cache.ts" in tree && !("vr_avatars.ts" in tree);
      },
    },
  ],
  "ch-14-two-places-at-once": [
    {
      instruction: "Create a second linked workspace folder for hotfix/ssl off main.",
      explanation:
        "'git worktree add -b <branch> <path> <base>' checks out a second branch in a separate folder without touching your current uncommitted work.",
      commandToType: "git worktree add -b hotfix/ssl ../hotfix main",
      isDone: (repo, history) =>
        Object.values(repo.worktrees).some((wt) => wt.path.includes("hotfix")) ||
        history.some((c) => c.includes("worktree add")),
    },
    {
      instruction: "Move into the new ../hotfix directory.",
      explanation: "Use 'cd ../hotfix' so your next edits happen inside the linked hotfix folder.",
      commandToType: "cd ../hotfix",
      isDone: (repo, history) =>
        getActiveWorktree(repo).path.includes("hotfix") ||
        history.some((c) => c.includes("cd ../hotfix")),
    },
    {
      instruction: "Update ssl.conf with the renewed 2027 certificate year.",
      explanation: "Write CERT_YEAR=2027 to ssl.conf inside the hotfix worktree.",
      commandToType: 'echo "CERT_YEAR=2027" > ssl.conf',
      isDone: (repo) =>
        (getActiveWorktree(repo).workingTree["ssl.conf"] ?? "").includes("2027") ||
        (branchTree(repo, "hotfix/ssl")["ssl.conf"] ?? "").includes("2027"),
    },
    {
      instruction: "Stage ssl.conf in the hotfix worktree.",
      explanation: "Run 'git add ssl.conf' so it is ready to commit.",
      commandToType: "git add ssl.conf",
      isDone: (repo) =>
        stagedText(repo, "ssl.conf").includes("2027") ||
        (branchTree(repo, "hotfix/ssl")["ssl.conf"] ?? "").includes("2027"),
    },
    {
      instruction: "Commit the staged SSL fix.",
      explanation: "Save the renewed SSL certificate on hotfix/ssl.",
      commandToType: 'git commit -m "fix: rotate ssl"',
      isDone: (repo) => (branchTree(repo, "hotfix/ssl")["ssl.conf"] ?? "").includes("2027"),
    },
    {
      instruction: "Return to your primary workspace folder.",
      explanation: "Switch back to /repo/providence-365 before deleting the temporary worktree.",
      commandToType: "cd /repo/providence-365",
      isDone: (repo) =>
        getActiveWorktree(repo).path === "/repo/providence-365" &&
        (branchTree(repo, "hotfix/ssl")["ssl.conf"] ?? "").includes("2027"),
    },
    {
      instruction: "Remove the temporary ../hotfix worktree cleanly.",
      explanation: "'git worktree remove ../hotfix' cleans up the linked checkout folder.",
      commandToType: "git worktree remove ../hotfix",
      isDone: (repo) =>
        !Object.values(repo.worktrees).some((wt) => wt.path.includes("hotfix")) &&
        Boolean(repo.branches["hotfix/ssl"]),
    },
  ],
  "ch-15-groundhog-day": [
    {
      instruction: "Turn on Git's automatic conflict memory (rerere).",
      explanation:
        "'git config rerere.enabled true' tells Git to remember how you solve a conflict so it can auto-solve it next time.",
      commandToType: "git config rerere.enabled true",
      isDone: (repo) => repo.config["rerere.enabled"] === "true",
    },
    {
      instruction: "Merge feat/alignment-v2 into main to trigger the conflict.",
      explanation:
        "Resolve policy.ts in the conflict dialog so it contains 'UNIFIED_POLICY = true', then save.",
      commandToType: "git merge feat/alignment-v2",
      isDone: (repo, history) =>
        history.some((c) => c.includes("merge")) && getConflictedPaths(repo).length === 0,
    },
    {
      instruction: "Stage policy.ts so Git records your conflict resolution in rerere.",
      explanation: "'git add policy.ts' marks the conflict resolved and saves the fingerprint.",
      commandToType: "git add policy.ts",
      isDone: (repo) => Object.keys(repo.rerere).length > 0,
    },
    {
      instruction: "Complete the merge commit.",
      explanation: "Save the resolved merge onto main.",
      commandToType: 'git commit -m "merge: unified policy"',
      isDone: (repo) => {
        const headHash = getHeadCommitHash(repo);
        const head = headHash ? repo.commits[headHash] : undefined;
        return Boolean(head && head.parents.length === 2);
      },
    },
  ],
  "ch-16-scorched-earth": [
    {
      instruction: "Erase the leaked keys CSV from EVERY historical commit in the repository.",
      explanation:
        "'git filter-repo --path <file> --invert-paths' rewrites every commit in history to remove that file completely.",
      commandToType: "git filter-repo --path training_data_leaked_keys.csv --invert-paths",
      isDone: (repo) =>
        !Object.values(repo.commits).some((c) => "training_data_leaked_keys.csv" in c.tree),
    },
    {
      instruction: "Push the rewritten clean history safely to origin/main.",
      explanation:
        "'git push --force-with-lease origin main' publishes the purged history to the remote safely.",
      commandToType: "git push --force-with-lease origin main",
      isDone: (repo) => repo.remotes.origin?.branches.main === repo.branches.main,
    },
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
