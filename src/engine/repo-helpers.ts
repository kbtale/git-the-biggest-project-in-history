import {
  assertSafeKey,
  createSafeRecord,
  isForbiddenKey,
  normalizeVirtualPath,
  setSafeEntry,
} from "../security/safe-keys";
import { computeShortHash } from "./hash";
import type {
  CommitNode,
  HeadState,
  IndexEntry,
  ReflogEntry,
  RemoteState,
  RepoState,
  TagEntry,
  WorkingFileStatus,
  WorktreeState,
} from "./types";

export function cloneStringRecord(source: Record<string, string>): Record<string, string> {
  const copy = createSafeRecord<string>();
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val !== undefined && !isForbiddenKey(key)) {
      copy[key] = val;
    }
  }
  return copy;
}

export function cloneIndexRecord(source: Record<string, IndexEntry>): Record<string, IndexEntry> {
  const copy = createSafeRecord<IndexEntry>();
  for (const key of Object.keys(source)) {
    const entry = source[key];
    if (!entry || isForbiddenKey(key)) continue;
    copy[key] = entry.mode === "normal" ? { mode: "normal", content: entry.content } : { ...entry };
  }
  return copy;
}

function cloneOperationState(op: RepoState["operation"]): RepoState["operation"] {
  switch (op.type) {
    case "idle":
      return { type: "idle" };
    case "merging":
      return { ...op };
    case "cherry-picking":
      return { ...op, queue: [...op.queue] };
    case "reverting":
      return { ...op, queue: [...op.queue] };
    case "rebasing":
      return {
        type: "rebasing",
        runtime: {
          ...op.runtime,
          remaining: op.runtime.remaining.map((item) => ({ ...item })),
          currentItem: op.runtime.currentItem ? { ...op.runtime.currentItem } : null,
          ...(op.runtime.squashBuffer ? { squashBuffer: [...op.runtime.squashBuffer] } : {}),
        },
      };
    case "interactive-rebase-plan":
      return {
        ...op,
        items: op.items.map((item) => ({ ...item })),
      };
  }
}

function cloneBisectState(bisect: RepoState["bisect"]): RepoState["bisect"] {
  if (!bisect) return null;
  return {
    ...bisect,
    good: [...bisect.good],
    skipped: [...bisect.skipped],
    candidates: [...bisect.candidates],
    origHead: { ...bisect.origHead },
    log: [...bisect.log],
  };
}

export function cloneRepoState(state: RepoState): RepoState {
  const commits = createSafeRecord<CommitNode>();
  for (const hash of Object.keys(state.commits)) {
    const commit = state.commits[hash];
    if (!commit) continue;
    commits[hash] = {
      ...commit,
      parents: [...commit.parents],
      tree: cloneStringRecord(commit.tree),
    };
  }

  const tags = createSafeRecord<TagEntry>();
  for (const name of Object.keys(state.tags)) {
    const tag = state.tags[name];
    if (tag) tags[name] = { ...tag };
  }

  const remotes = createSafeRecord<RemoteState>();
  for (const name of Object.keys(state.remotes)) {
    const remote = state.remotes[name];
    if (!remote) continue;
    remotes[name] = {
      name: remote.name,
      url: remote.url,
      branches: cloneStringRecord(remote.branches),
      tags: cloneStringRecord(remote.tags),
      tracking: cloneStringRecord(remote.tracking),
    };
  }

  const worktrees = createSafeRecord<WorktreeState>();
  for (const id of Object.keys(state.worktrees)) {
    const wt = state.worktrees[id];
    if (!wt) continue;
    worktrees[id] = {
      ...wt,
      head: { ...wt.head },
      workingTree: cloneStringRecord(wt.workingTree),
      index: cloneIndexRecord(wt.index),
    };
  }

  const branchReflogs = createSafeRecord<ReflogEntry[]>();
  for (const name of Object.keys(state.branchReflogs)) {
    const entries = state.branchReflogs[name];
    if (entries) branchReflogs[name] = entries.map((e) => ({ ...e }));
  }

  const rerere = createSafeRecord<RepoState["rerere"][string]>();
  for (const key of Object.keys(state.rerere)) {
    const entry = state.rerere[key];
    if (entry) rerere[key] = { ...entry };
  }

  return {
    commits,
    branches: cloneStringRecord(state.branches),
    branchUpstreams: cloneStringRecord(state.branchUpstreams),
    tags,
    remotes,
    config: cloneStringRecord(state.config),
    worktrees,
    activeWorktreeId: state.activeWorktreeId,
    reflog: state.reflog.map((e) => ({ ...e })),
    branchReflogs,
    stash: state.stash.map((s) => ({
      ...s,
      workingTree: cloneStringRecord(s.workingTree),
      index: cloneIndexRecord(s.index),
      untracked: cloneStringRecord(s.untracked),
    })),
    operation: cloneOperationState(state.operation),
    bisect: cloneBisectState(state.bisect),
    rerere,
    origHead: state.origHead,
    mergeHead: state.mergeHead,
    cherryPickHead: state.cherryPickHead,
    rebaseHead: state.rebaseHead,
    fetchHead: state.fetchHead,
    previousBranch: state.previousBranch,
    gitignore: [...state.gitignore],
    counter: state.counter,
    protectedBranches: [...state.protectedBranches],
    ...(state.requireSignoff !== undefined ? { requireSignoff: state.requireSignoff } : {}),
    ...(state.forbidDirectMainPush !== undefined
      ? { forbidDirectMainPush: state.forbidDirectMainPush }
      : {}),
    ...(state.forbidUnsafeForcePush !== undefined
      ? { forbidUnsafeForcePush: state.forbidUnsafeForcePush }
      : {}),
  };
}

export function getActiveWorktree(state: RepoState): WorktreeState {
  const wt = state.worktrees[state.activeWorktreeId];
  if (!wt) {
    throw new Error(`Active worktree '${state.activeWorktreeId}' does not exist`);
  }
  return wt;
}

export function getHeadCommitHash(state: RepoState): string | null {
  const wt = getActiveWorktree(state);
  if (wt.head.type === "detached") {
    return wt.head.commit;
  }
  return state.branches[wt.head.name] ?? null;
}

export function getHeadBranchName(state: RepoState): string | null {
  const wt = getActiveWorktree(state);
  return wt.head.type === "branch" ? wt.head.name : null;
}

export function getHeadTree(state: RepoState): Record<string, string> {
  const hash = getHeadCommitHash(state);
  if (!hash) {
    return createSafeRecord<string>();
  }
  const commit = state.commits[hash];
  return commit ? cloneStringRecord(commit.tree) : createSafeRecord<string>();
}

export function buildIndexFromTree(tree: Record<string, string>): Record<string, IndexEntry> {
  const index = createSafeRecord<IndexEntry>();
  for (const path of Object.keys(tree)) {
    const content = tree[path];
    if (content !== undefined) {
      index[path] = { mode: "normal", content };
    }
  }
  return index;
}

export function treeFromIndex(index: Record<string, IndexEntry>): Record<string, string> {
  const tree = createSafeRecord<string>();
  for (const path of Object.keys(index)) {
    const entry = index[path];
    if (entry && entry.mode === "normal") {
      tree[path] = entry.content;
    }
  }
  return tree;
}

export function hasConflicts(state: RepoState): boolean {
  const wt = getActiveWorktree(state);
  return Object.values(wt.index).some((entry) => entry.mode === "conflict");
}

export function getConflictedPaths(state: RepoState): string[] {
  const wt = getActiveWorktree(state);
  return Object.keys(wt.index)
    .filter((path) => wt.index[path]?.mode === "conflict")
    .sort();
}

export function isIgnoredPath(path: string, patterns: string[]): boolean {
  for (const rawPattern of patterns) {
    const pattern = rawPattern.trim();
    if (!pattern || pattern.startsWith("#")) continue;
    if (pattern.endsWith("/")) {
      if (path.startsWith(pattern) || path.includes(`/${pattern}`)) return true;
      continue;
    }
    if (pattern.startsWith("*.")) {
      if (path.endsWith(pattern.slice(1))) return true;
      continue;
    }
    if (path === pattern || path.endsWith(`/${pattern}`)) {
      return true;
    }
  }
  return false;
}

export function matchesPathspec(path: string, pathspecs: string[]): boolean {
  if (pathspecs.length === 0) return true;
  const includes: string[] = [];
  const excludes: string[] = [];
  for (const spec of pathspecs) {
    if (spec.startsWith(":!")) {
      excludes.push(spec.slice(2));
    } else {
      includes.push(spec);
    }
  }
  const matchSingle = (target: string, pattern: string): boolean => {
    if (pattern === "." || pattern === "*" || pattern === "./") return true;
    const clean = pattern.replace(/^\.\//, "").replace(/\/$/, "");
    if (clean.startsWith("*.")) {
      return target.endsWith(clean.slice(1));
    }
    return target === clean || target.startsWith(`${clean}/`);
  };
  const included = includes.length === 0 || includes.some((p) => matchSingle(path, p));
  if (!included) return false;
  return !excludes.some((p) => matchSingle(path, p));
}

export function computeWorkingStatus(state: RepoState): WorkingFileStatus[] {
  const wt = getActiveWorktree(state);
  const headTree = getHeadTree(state);
  const allPaths = new Set<string>([
    ...Object.keys(headTree),
    ...Object.keys(wt.index),
    ...Object.keys(wt.workingTree),
  ]);

  const statuses: WorkingFileStatus[] = [];
  for (const path of [...allPaths].sort()) {
    const inHead = headTree[path];
    const idxEntry = wt.index[path];
    const inWork = wt.workingTree[path];

    if (idxEntry?.mode === "conflict") {
      statuses.push({ path, staged: "U", unstaged: "U", conflicted: true });
      continue;
    }

    const idxContent = idxEntry?.mode === "normal" ? idxEntry.content : undefined;
    let staged: WorkingFileStatus["staged"] = " ";
    if (inHead === undefined && idxContent !== undefined) {
      staged = "A";
    } else if (inHead !== undefined && idxContent === undefined) {
      staged = "D";
    } else if (inHead !== undefined && idxContent !== undefined && inHead !== idxContent) {
      staged = "M";
    }

    let unstaged: WorkingFileStatus["unstaged"] = " ";
    if (idxContent === undefined && inWork !== undefined) {
      unstaged = isIgnoredPath(path, state.gitignore) ? "!" : "?";
    } else if (idxContent !== undefined && inWork === undefined) {
      unstaged = "D";
    } else if (idxContent !== undefined && inWork !== undefined && idxContent !== inWork) {
      unstaged = "M";
    }

    if (staged !== " " || unstaged !== " ") {
      statuses.push({ path, staged, unstaged, conflicted: false });
    }
  }
  return statuses;
}

export function isWorkingTreeDirty(state: RepoState, includeUntracked = false): boolean {
  return computeWorkingStatus(state).some((item) => {
    if (item.conflicted) return true;
    if (item.staged !== " ") return true;
    if (item.unstaged === "M" || item.unstaged === "D") return true;
    return includeUntracked && item.unstaged === "?";
  });
}

export function recordReflog(
  state: RepoState,
  hash: string,
  action: string,
  message: string,
  branchName?: string | null,
): void {
  const entry: ReflogEntry = {
    hash,
    action,
    message,
    timestamp: 1_760_000_000 + state.counter * 60,
  };
  state.reflog.unshift(entry);
  if (branchName && !isForbiddenKey(branchName)) {
    const existing = state.branchReflogs[branchName] ?? [];
    existing.unshift({ ...entry });
    state.branchReflogs[branchName] = existing;
  }
}

export function createCommitObject(
  state: RepoState,
  params: {
    parents: string[];
    tree: Record<string, string>;
    message: string;
    author?: string;
    email?: string;
    testStatus?: "pass" | "fail" | "skip";
  },
): CommitNode {
  state.counter += 1;
  const author = params.author ?? state.config["user.name"] ?? "Intern #4091";
  const email = params.email ?? state.config["user.email"] ?? "intern4091@heavig.corp";
  const timestamp = 1_760_000_000 + state.counter * 60;
  const sortedKeys = Object.keys(params.tree).sort();
  const treeSeed = sortedKeys.map((k) => `${k}=${params.tree[k] ?? ""}`);
  let hash = computeShortHash([
    ...params.parents,
    params.message,
    author,
    String(state.counter),
    ...treeSeed,
  ]);
  while (state.commits[hash]) {
    state.counter += 1;
    hash = computeShortHash([hash, String(state.counter)]);
  }
  const commit: CommitNode = {
    hash,
    parents: [...params.parents],
    tree: cloneStringRecord(params.tree),
    message: params.message,
    author,
    email,
    timestamp,
    ...(params.testStatus ? { testStatus: params.testStatus } : {}),
  };
  state.commits[hash] = commit;
  return commit;
}

export function isValidBranchName(name: string): boolean {
  if (!name || isForbiddenKey(name)) return false;
  if (
    name.startsWith("-") ||
    name.startsWith("/") ||
    name.endsWith("/") ||
    name.endsWith(".lock")
  ) {
    return false;
  }
  if (
    name.includes("..") ||
    name.includes("~") ||
    name.includes("^") ||
    name.includes(":") ||
    name.includes(" ")
  ) {
    return false;
  }
  return /^[a-zA-Z0-9._/-]+$/.test(name);
}

export function resolveRevision(state: RepoState, rawExpr: string): string | null {
  const expr = rawExpr.trim();
  if (!expr) return null;

  if (expr === "-") {
    if (!state.previousBranch) return null;
    return state.branches[state.previousBranch] ?? null;
  }

  if (expr.startsWith(":/")) {
    const query = expr.slice(2).toLowerCase();
    const all = Object.values(state.commits).sort((a, b) => b.timestamp - a.timestamp);
    const match = all.find((c) => c.message.toLowerCase().includes(query));
    return match?.hash ?? null;
  }

  const reflogMatch = /^([^@{}]+)@\{(\d+|u|upstream)\}(.*)$/.exec(expr);
  if (reflogMatch) {
    const refPart = reflogMatch[1] ?? "";
    const selector = reflogMatch[2] ?? "";
    const suffix = reflogMatch[3] ?? "";
    let baseHash: string | null = null;
    if (selector === "u" || selector === "upstream") {
      const targetBranch = refPart === "HEAD" ? getHeadBranchName(state) : refPart;
      if (!targetBranch) return null;
      const upstream = state.branchUpstreams[targetBranch];
      if (!upstream) return null;
      baseHash = resolveBaseRef(state, upstream);
    } else {
      const index = Number.parseInt(selector, 10);
      if (refPart === "HEAD") {
        baseHash = state.reflog[index]?.hash ?? null;
      } else {
        baseHash = state.branchReflogs[refPart]?.[index]?.hash ?? null;
      }
    }
    if (!baseHash) return null;
    return suffix ? applyRevisionSuffix(state, baseHash, suffix) : baseHash;
  }

  const splitMatch = /^([^~^]+)([~^].*)$/.exec(expr);
  if (splitMatch) {
    const basePart = splitMatch[1] ?? "";
    const suffix = splitMatch[2] ?? "";
    const baseHash = resolveBaseRef(state, basePart);
    if (!baseHash) return null;
    return applyRevisionSuffix(state, baseHash, suffix);
  }

  return resolveBaseRef(state, expr);
}

function resolveBaseRef(state: RepoState, ref: string): string | null {
  if (ref === "HEAD" || ref === "@") return getHeadCommitHash(state);
  if (ref === "ORIG_HEAD") return state.origHead;
  if (ref === "MERGE_HEAD") return state.mergeHead;
  if (ref === "CHERRY_PICK_HEAD") return state.cherryPickHead;
  if (ref === "REBASE_HEAD") return state.rebaseHead;
  if (ref === "FETCH_HEAD") return state.fetchHead;
  if (ref === "BISECT_HEAD") return state.bisect?.current ?? null;
  if (ref === "@{u}" || ref === "@{upstream}") {
    const branch = getHeadBranchName(state);
    if (!branch) return null;
    const upstream = state.branchUpstreams[branch];
    return upstream ? resolveBaseRef(state, upstream) : null;
  }

  if (state.branches[ref]) return state.branches[ref] ?? null;
  if (state.tags[ref]) return state.tags[ref]?.target ?? null;

  const slashIdx = ref.indexOf("/");
  if (slashIdx > 0) {
    const remoteName = ref.slice(0, slashIdx);
    const remoteBranch = ref.slice(slashIdx + 1);
    const remote = state.remotes[remoteName];
    if (remote?.tracking[remoteBranch]) {
      return remote.tracking[remoteBranch] ?? null;
    }
  }

  if (state.commits[ref]) return ref;
  if (ref.length >= 4 && /^[0-9a-f]+$/i.test(ref)) {
    const matches = Object.keys(state.commits).filter((h) => h.startsWith(ref.toLowerCase()));
    if (matches.length === 1) {
      return matches[0] ?? null;
    }
  }

  return null;
}

function applyRevisionSuffix(state: RepoState, startHash: string, suffix: string): string | null {
  let current: string | null = startHash;
  let idx = 0;
  while (idx < suffix.length && current) {
    const ch = suffix[idx];
    if (ch === "~") {
      idx++;
      let numStr = "";
      while (idx < suffix.length && /\d/.test(suffix[idx] ?? "")) {
        numStr += suffix[idx];
        idx++;
      }
      const steps = numStr ? Number.parseInt(numStr, 10) : 1;
      for (let s = 0; s < steps; s++) {
        const node: CommitNode | undefined = current ? state.commits[current] : undefined;
        current = node?.parents[0] ?? null;
        if (!current) return null;
      }
      continue;
    }
    if (ch === "^") {
      idx++;
      let numStr = "";
      while (idx < suffix.length && /\d/.test(suffix[idx] ?? "")) {
        numStr += suffix[idx];
        idx++;
      }
      const parentNum = numStr ? Number.parseInt(numStr, 10) : 1;
      if (parentNum === 0) continue;
      const node: CommitNode | undefined = current ? state.commits[current] : undefined;
      current = node?.parents[parentNum - 1] ?? null;
      if (!current) return null;
      continue;
    }
    return null;
  }
  return current;
}

export function getAncestorsSet(state: RepoState, startHash: string): Set<string> {
  const visited = new Set<string>();
  const stack: string[] = [startHash];
  while (stack.length > 0) {
    const hash = stack.pop();
    if (!hash || visited.has(hash)) continue;
    const node = state.commits[hash];
    if (!node) continue;
    visited.add(hash);
    for (const parent of node.parents) {
      if (!visited.has(parent)) {
        stack.push(parent);
      }
    }
  }
  return visited;
}

export function isAncestor(
  state: RepoState,
  ancestorHash: string,
  descendantHash: string,
): boolean {
  return getAncestorsSet(state, descendantHash).has(ancestorHash);
}

export function findMergeBase(state: RepoState, hashA: string, hashB: string): string | null {
  const ancestorsA = getAncestorsSet(state, hashA);
  const visited = new Set<string>();
  const queue: string[] = [hashB];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || visited.has(current)) continue;
    visited.add(current);
    if (ancestorsA.has(current)) {
      return current;
    }
    const node = state.commits[current];
    if (!node) continue;
    for (const parent of node.parents) {
      queue.push(parent);
    }
  }
  return null;
}

export function getFirstParentChain(
  state: RepoState,
  fromExclusive: string | null,
  toInclusive: string,
): string[] {
  const chain: string[] = [];
  const excluded = fromExclusive ? getAncestorsSet(state, fromExclusive) : new Set<string>();
  let curr: string | null = toInclusive;
  const seen = new Set<string>();
  while (curr && !excluded.has(curr) && !seen.has(curr)) {
    seen.add(curr);
    chain.push(curr);
    curr = state.commits[curr]?.parents[0] ?? null;
  }
  return chain.reverse();
}

export function getReachableCommits(state: RepoState, roots: string[]): Set<string> {
  const reachable = new Set<string>();
  const stack = [...roots];
  while (stack.length > 0) {
    const hash = stack.pop();
    if (!hash || reachable.has(hash)) continue;
    const node = state.commits[hash];
    if (!node) continue;
    reachable.add(hash);
    for (const p of node.parents) {
      if (!reachable.has(p)) stack.push(p);
    }
  }
  return reachable;
}

export function getAllReferencedRoots(state: RepoState): string[] {
  const roots = new Set<string>();
  const headHash = getHeadCommitHash(state);
  if (headHash) roots.add(headHash);
  for (const hash of Object.values(state.branches)) roots.add(hash);
  for (const tag of Object.values(state.tags)) roots.add(tag.target);
  for (const remote of Object.values(state.remotes)) {
    for (const hash of Object.values(remote.tracking)) roots.add(hash);
  }
  for (const wt of Object.values(state.worktrees)) {
    if (wt.head.type === "detached") roots.add(wt.head.commit);
  }
  return [...roots];
}

export function getAheadBehind(
  state: RepoState,
  localHash: string,
  upstreamHash: string,
): { ahead: number; behind: number } {
  const localAncestors = getAncestorsSet(state, localHash);
  const upstreamAncestors = getAncestorsSet(state, upstreamHash);
  let ahead = 0;
  let behind = 0;
  for (const h of localAncestors) {
    if (!upstreamAncestors.has(h)) ahead++;
  }
  for (const h of upstreamAncestors) {
    if (!localAncestors.has(h)) behind++;
  }
  return { ahead, behind };
}

export function updateHeadPointer(state: RepoState, nextHead: HeadState): void {
  const wt = getActiveWorktree(state);
  wt.head = nextHead;
}

export function setBranchTip(state: RepoState, branchName: string, commitHash: string): void {
  assertSafeKey(branchName);
  setSafeEntry(state.branches, branchName, commitHash);
}

export function safePath(raw: string): string | null {
  return normalizeVirtualPath(raw);
}

export interface InitialRepoOptions {
  initialFiles?: Record<string, string>;
  initialMessage?: string;
  defaultBranch?: string;
  author?: string;
  email?: string;
  gitignore?: string[];
  remoteUrl?: string;
  withRemote?: boolean;
}

export function createBaseRepoState(options: InitialRepoOptions = {}): RepoState {
  const defaultBranch = options.defaultBranch ?? "main";
  const author = options.author ?? "Maren Vance";
  const email = options.email ?? "mvance@heavig.corp";
  const config = createSafeRecord<string>([
    ["user.name", "Intern #4091"],
    ["user.email", "intern4091@heavig.corp"],
    ["init.defaultbranch", defaultBranch],
    ["merge.conflictstyle", "merge"],
    ["rerere.enabled", "false"],
    ["pull.rebase", "false"],
    ["rebase.autosquash", "false"],
    ["rebase.autostash", "false"],
  ]);

  const state: RepoState = {
    commits: createSafeRecord<CommitNode>(),
    branches: createSafeRecord<string>(),
    branchUpstreams: createSafeRecord<string>(),
    tags: createSafeRecord<TagEntry>(),
    remotes: createSafeRecord<RemoteState>(),
    config,
    worktrees: createSafeRecord<WorktreeState>(),
    activeWorktreeId: "main",
    reflog: [],
    branchReflogs: createSafeRecord<ReflogEntry[]>(),
    stash: [],
    operation: { type: "idle" },
    bisect: null,
    rerere: createSafeRecord<RepoState["rerere"][string]>(),
    origHead: null,
    mergeHead: null,
    cherryPickHead: null,
    rebaseHead: null,
    fetchHead: null,
    previousBranch: null,
    gitignore: options.gitignore ? [...options.gitignore] : [".DS_Store", "*.log"],
    counter: 0,
    protectedBranches: [],
  };

  const files = createSafeRecord<string>();
  const sourceFiles = options.initialFiles ?? {
    "README.md": "# heavig/providence-365\nCognitive substrate for quarterly earnings alignment.\n",
  };
  for (const key of Object.keys(sourceFiles)) {
    const clean = normalizeVirtualPath(key);
    const val = sourceFiles[key];
    if (clean && val !== undefined) {
      files[clean] = val;
    }
  }

  const rootCommit = createCommitObject(state, {
    parents: [],
    tree: files,
    message: options.initialMessage ?? "chore: bootstrap providence-365 monorepo",
    author,
    email,
    testStatus: "pass",
  });

  setBranchTip(state, defaultBranch, rootCommit.hash);
  state.worktrees.main = {
    id: "main",
    path: "/repo/providence-365",
    head: { type: "branch", name: defaultBranch },
    workingTree: cloneStringRecord(files),
    index: buildIndexFromTree(files),
  };

  recordReflog(state, rootCommit.hash, "commit (initial)", rootCommit.message, defaultBranch);

  if (options.withRemote !== false) {
    const remoteBranches = createSafeRecord<string>([[defaultBranch, rootCommit.hash]]);
    const tracking = createSafeRecord<string>([[defaultBranch, rootCommit.hash]]);
    state.remotes.origin = {
      name: "origin",
      url: options.remoteUrl ?? "https://git.heavig.corp/providence-365.git",
      branches: remoteBranches,
      tags: createSafeRecord<string>(),
      tracking,
    };
    state.branchUpstreams[defaultBranch] = `origin/${defaultBranch}`;
  }

  return state;
}
