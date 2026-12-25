import { getHeadCommitHash, hasConflicts } from "./repo-helpers";
import type { ExecutionResult, RepoState } from "./types";

export type GitDisasterKind =
  | "hard-reset-loss"
  | "force-push-main"
  | "detached-head-commit"
  | "branch-deleted"
  | "merge-conflict";

export interface GitDisasterAlert {
  kind: GitDisasterKind;
  badge: string;
  headline: string;
  marenLine: string;
  rescueCommand: string;
  rescueHint: string;
}

const HARD_RESET_RE = /^\s*git\s+reset\b.*--hard\b/i;
const FORCE_PUSH_RE = /^\s*git\s+push\b.*(?:\s-f\b|--force\b)(?!-with-lease)/i;
const FORCE_DELETE_BRANCH_RE = /^\s*git\s+branch\b.*\s-D\b/;
const REFLOG_RE = /^\s*git\s+reflog\b/i;
const SWITCH_CREATE_RE = /^\s*git\s+(?:switch\s+-c|checkout\s+-b)\b/i;
const MERGE_ABORT_RE = /^\s*git\s+merge\s+--abort\b/i;
const REVERT_RE = /^\s*git\s+revert\b/i;
const MAIN_REF_RE = /\bmain\b/;

const DISASTER_ALERTS: Record<GitDisasterKind, GitDisasterAlert> = {
  "hard-reset-loss": {
    kind: "hard-reset-loss",
    badge: "REFLOG RESCUE",
    headline: "Hard reset moved HEAD backward.",
    marenLine:
      "Relax. The commits you just wiped are still sitting in your local reflog. Check HEAD@{1} before touching anything else.",
    rescueCommand: "git reflog",
    rescueHint: "Inspect previous HEAD positions to recover lost commits.",
  },
  "force-push-main": {
    kind: "force-push-main",
    badge: "FORCE PUSH ALARM",
    headline: "You just rewrote shared history on main.",
    marenLine:
      "Anyone else pulling main now gets a broken graph. Next time, revert the bad commit forward instead of overwriting history.",
    rescueCommand: "git revert HEAD",
    rescueHint: "Undo commits safely on shared branches with an inverse commit.",
  },
  "detached-head-commit": {
    kind: "detached-head-commit",
    badge: "DETACHED HEAD",
    headline: "You committed with no branch attached.",
    marenLine:
      "That commit floats loose the second you switch away. Put a branch label on it right now so Git keeps it.",
    rescueCommand: "git switch -c rescue-work",
    rescueHint: "Create a branch pointing at your current detached commit.",
  },
  "branch-deleted": {
    kind: "branch-deleted",
    badge: "DELETED BRANCH",
    headline: "Force-deleted a branch pointer.",
    marenLine:
      "The label is gone, not the commits. Your reflog still remembers where that branch tip sat.",
    rescueCommand: "git reflog",
    rescueHint: "Find the deleted tip hash and re-create the branch.",
  },
  "merge-conflict": {
    kind: "merge-conflict",
    badge: "MERGE CONFLICT",
    headline: "Two branches edited the same lines.",
    marenLine:
      "Nothing is broken. Git paused so you can pick the real code. If you want out, run git merge --abort.",
    rescueCommand: "git status -sb",
    rescueHint: "List conflicted files or back out with git merge --abort.",
  },
};

function isHardResetLoss(prevRepo: RepoState, nextRepo: RepoState, command: string): boolean {
  if (!HARD_RESET_RE.test(command)) return false;
  return getHeadCommitHash(prevRepo) !== getHeadCommitHash(nextRepo) || prevRepo !== nextRepo;
}

export function detectGitDisaster(
  prevRepo: RepoState,
  nextRepo: RepoState,
  command: string,
  result: ExecutionResult,
): GitDisasterAlert | null {
  if (result.events.some((e) => e.type === "conflict-triggered")) {
    return DISASTER_ALERTS["merge-conflict"];
  }
  if (result.exitCode !== 0) return null;
  if (isHardResetLoss(prevRepo, nextRepo, command)) {
    return DISASTER_ALERTS["hard-reset-loss"];
  }
  if (FORCE_PUSH_RE.test(command) && MAIN_REF_RE.test(command)) {
    return DISASTER_ALERTS["force-push-main"];
  }
  if (result.events.some((e) => e.type === "commit-created" && e.branch === null)) {
    return DISASTER_ALERTS["detached-head-commit"];
  }
  if (
    FORCE_DELETE_BRANCH_RE.test(command) &&
    result.events.some((e) => e.type === "branch-deleted")
  ) {
    return DISASTER_ALERTS["branch-deleted"];
  }
  return null;
}

export function isDisasterResolved(
  disaster: GitDisasterAlert,
  command: string,
  nextRepo: RepoState,
  exitCode: number,
): boolean {
  if (exitCode !== 0) return false;
  switch (disaster.kind) {
    case "hard-reset-loss":
    case "branch-deleted":
      return REFLOG_RE.test(command);
    case "detached-head-commit":
      return SWITCH_CREATE_RE.test(command);
    case "force-push-main":
      return REVERT_RE.test(command);
    case "merge-conflict":
      return MERGE_ABORT_RE.test(command) || !hasConflicts(nextRepo);
  }
}
