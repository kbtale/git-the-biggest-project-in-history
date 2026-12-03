export type TerminalTone =
  | "default"
  | "muted"
  | "success"
  | "warning"
  | "error"
  | "accent"
  | "diff-add"
  | "diff-del"
  | "diff-hunk"
  | "tip";

export interface TerminalLine {
  text: string;
  tone: TerminalTone;
}

export interface CommitNode {
  hash: string;
  parents: string[];
  tree: Record<string, string>;
  message: string;
  author: string;
  email: string;
  timestamp: number;
  testStatus?: "pass" | "fail" | "skip";
  note?: string;
}

export type IndexEntry =
  | {
      mode: "normal";
      content: string;
    }
  | {
      mode: "conflict";
      base: string | null;
      ours: string | null;
      theirs: string | null;
      oursLabel: string;
      theirsLabel: string;
    };

export type HeadState =
  | {
      type: "branch";
      name: string;
    }
  | {
      type: "detached";
      commit: string;
    };

export interface WorktreeState {
  id: string;
  path: string;
  head: HeadState;
  workingTree: Record<string, string>;
  index: Record<string, IndexEntry>;
  locked?: boolean;
  lockReason?: string;
}

export interface ReflogEntry {
  hash: string;
  action: string;
  message: string;
  timestamp: number;
}

export interface StashEntry {
  id: number;
  message: string;
  branch: string;
  parentHash: string;
  workingTree: Record<string, string>;
  index: Record<string, IndexEntry>;
  untracked: Record<string, string>;
}

export interface RemoteState {
  name: string;
  url: string;
  branches: Record<string, string>;
  tags: Record<string, string>;
  tracking: Record<string, string>;
}

export interface TagEntry {
  name: string;
  target: string;
  annotated: boolean;
  message?: string;
  tagger?: string;
}

export type RebaseAction = "pick" | "reword" | "edit" | "squash" | "fixup" | "drop";

export interface RebaseTodoItem {
  action: RebaseAction;
  hash: string;
  message: string;
}

export interface RebaseRuntimeState {
  onto: string;
  originalBranch: string | null;
  originalHeadCommit: string;
  remaining: RebaseTodoItem[];
  currentItem: RebaseTodoItem | null;
  execCommand?: string;
  autostashApplied?: boolean;
  squashBuffer?: string[];
  waitingForEdit?: boolean;
}

export type OperationState =
  | { type: "idle" }
  | {
      type: "merging";
      theirsHash: string;
      theirsLabel: string;
      squash: boolean;
      noCommit: boolean;
      message: string;
    }
  | {
      type: "cherry-picking";
      queue: string[];
      currentHash: string;
      noCommit: boolean;
      recordOrigin: boolean;
      mainlineParent?: number;
      strategyOption?: "ours" | "theirs";
    }
  | {
      type: "reverting";
      queue: string[];
      currentHash: string;
      noCommit: boolean;
      mainlineParent?: number;
    }
  | {
      type: "rebasing";
      runtime: RebaseRuntimeState;
    }
  | {
      type: "interactive-rebase-plan";
      base: string;
      onto: string;
      originalBranch: string | null;
      originalHeadCommit: string;
      items: RebaseTodoItem[];
      autosquash: boolean;
      execCommand?: string;
      autostashApplied?: boolean;
    };

export interface BisectState {
  active: boolean;
  good: string[];
  bad: string | null;
  skipped: string[];
  candidates: string[];
  current: string | null;
  origHead: HeadState;
  stepsTaken: number;
  log: string[];
  termGood: string;
  termBad: string;
}

export interface RerereEntry {
  fingerprint: string;
  path: string;
  preimage: string;
  postimage: string | null;
  resolved: boolean;
}

export interface RepoState {
  commits: Record<string, CommitNode>;
  branches: Record<string, string>;
  branchUpstreams: Record<string, string>;
  tags: Record<string, TagEntry>;
  remotes: Record<string, RemoteState>;
  config: Record<string, string>;
  worktrees: Record<string, WorktreeState>;
  activeWorktreeId: string;
  reflog: ReflogEntry[];
  branchReflogs: Record<string, ReflogEntry[]>;
  stash: StashEntry[];
  operation: OperationState;
  bisect: BisectState | null;
  rerere: Record<string, RerereEntry>;
  origHead: string | null;
  mergeHead: string | null;
  cherryPickHead: string | null;
  rebaseHead: string | null;
  fetchHead: string | null;
  previousBranch: string | null;
  gitignore: string[];
  counter: number;
  protectedBranches: string[];
  requireSignoff?: boolean;
  forbidDirectMainPush?: boolean;
  forbidUnsafeForcePush?: boolean;
}

export type GraphAnimationEvent =
  | { type: "commit-created"; hash: string; parents: string[]; branch: string | null }
  | { type: "branch-created"; name: string; target: string }
  | { type: "branch-moved"; name: string; from: string; to: string }
  | { type: "branch-deleted"; name: string }
  | { type: "head-moved"; from: string | null; to: string | null }
  | { type: "conflict-triggered"; paths: string[] }
  | { type: "conflict-resolved"; path: string }
  | { type: "stash-pushed"; count: number }
  | { type: "stash-popped"; count: number }
  | { type: "commits-rebased"; oldHashes: string[]; newHashes: string[] }
  | { type: "history-rewritten"; rewrittenCount: number }
  | { type: "bisect-step"; current: string | null; remaining: number }
  | { type: "worktree-added"; path: string; branch: string | null }
  | { type: "worktree-removed"; path: string }
  | { type: "remote-synced"; remote: string; branch: string; hash: string }
  | { type: "rerere-replayed"; path: string };

export interface DiffHunkLine {
  kind: "context" | "add" | "del";
  text: string;
}

export interface DiffHunk {
  id: string;
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  header: string;
  lines: DiffHunkLine[];
}

export type UiAction =
  | { type: "open-conflict-resolver"; paths: string[] }
  | {
      type: "open-rebase-editor";
      base: string;
      items: RebaseTodoItem[];
      autosquash: boolean;
    }
  | { type: "open-patch-stager"; path: string; hunks: DiffHunk[] }
  | { type: "clear-terminal" };

export interface ExecutionResult {
  nextState: RepoState;
  lines: TerminalLine[];
  exitCode: number;
  events: GraphAnimationEvent[];
  coachTip?: string;
  uiAction?: UiAction;
}

export interface WorkingFileStatus {
  path: string;
  staged: " " | "A" | "M" | "D" | "U";
  unstaged: " " | "M" | "D" | "?" | "!" | "U";
  conflicted: boolean;
}
