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

function safeDeepClone<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => safeDeepClone(item)) as unknown as T;
  const proto = Object.getPrototypeOf(value);
  const out: Record<string, unknown> = proto === null ? Object.create(null) : {};
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (isForbiddenKey(key)) continue;
    out[key] = safeDeepClone((value as Record<string, unknown>)[key]);
  }
  return out as T;
}

export function cloneStringRecord(source: Record<string, string>): Record<string, string> {
  const copy = createSafeRecord<string>();
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val !== undefined && !isForbiddenKey(key)) copy[key] = val;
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

export function cloneRepoState(state: RepoState): RepoState {
  return safeDeepClone(state);
}

export function getActiveWorktree(state: RepoState): WorktreeState {
  const wt = state.worktrees[state.activeWorktreeId];
  if (!wt) throw new Error(`Active worktree '${state.activeWorktreeId}' does not exist`);
  return wt;
}

export function getHeadCommitHash(state: RepoState): string | null {
  const wt = getActiveWorktree(state);
  return wt.head.type === "detached" ? wt.head.commit : (state.branches[wt.head.name] ?? null);
}

export function getHeadBranchName(state: RepoState): string | null {
  const wt = getActiveWorktree(state);
  return wt.head.type === "branch" ? wt.head.name : null;
}

export function getHeadTree(state: RepoState): Record<string, string> {
  const hash = getHeadCommitHash(state);
  const commit = hash ? state.commits[hash] : undefined;
  return commit ? cloneStringRecord(commit.tree) : createSafeRecord<string>();
}

export function buildIndexFromTree(tree: Record<string, string>): Record<string, IndexEntry> {
  const index = createSafeRecord<IndexEntry>();
  for (const path of Object.keys(tree)) {
    const content = tree[path];
    if (content !== undefined) index[path] = { mode: "normal", content };
  }
  return index;
}

export function treeFromIndex(index: Record<string, IndexEntry>): Record<string, string> {
  const tree = createSafeRecord<string>();
  for (const path of Object.keys(index)) {
    const entry = index[path];
    if (entry?.mode === "normal") tree[path] = entry.content;
  }
  return tree;
}

export function hasConflicts(state: RepoState): boolean {
  return Object.values(getActiveWorktree(state).index).some((e) => e.mode === "conflict");
}

export function getConflictedPaths(state: RepoState): string[] {
  const wt = getActiveWorktree(state);
  return Object.keys(wt.index)
    .filter((p) => wt.index[p]?.mode === "conflict")
    .sort();
}

export function isIgnoredPath(path: string, patterns: string[]): boolean {
  for (const raw of patterns) {
    const pat = raw.trim();
    if (!pat || pat.startsWith("#")) continue;
    if (pat.endsWith("/") && (path.startsWith(pat) || path.includes(`/${pat}`))) return true;
    if (pat.startsWith("*.") && path.endsWith(pat.slice(1))) return true;
    if (path === pat || path.endsWith(`/${pat}`)) return true;
  }
  return false;
}

const LEADING_DOT_SLASH_RE = /^\.\//;
const TRAILING_SLASH_RE = /\/$/;
const INVALID_BRANCH_RE = /^[-/]|\/$|\.lock$|\.\.|[~^: ]/;
const VALID_BRANCH_CHARS_RE = /^[a-zA-Z0-9._/-]+$/;
const HEX_HASH_RE = /^[0-9a-f]+$/i;
const REFLOG_REV_RE = /^([^@{}]+)@\{(\d+|u|upstream)\}(.*)$/;
const SPLIT_REV_RE = /^([^~^]+)([~^].*)$/;

function matchSinglePathspec(target: string, pattern: string): boolean {
  if (pattern === "." || pattern === "*" || pattern === "./") return true;
  const clean = pattern.replace(LEADING_DOT_SLASH_RE, "").replace(TRAILING_SLASH_RE, "");
  if (clean.startsWith("*.")) return target.endsWith(clean.slice(1));
  return target === clean || target.startsWith(`${clean}/`);
}

export function matchesPathspec(path: string, pathspecs: string[]): boolean {
  if (pathspecs.length === 0) return true;
  const includes = pathspecs.filter((s) => !s.startsWith(":!"));
  const excludes = pathspecs.filter((s) => s.startsWith(":!")).map((s) => s.slice(2));
  const ok = includes.length === 0 || includes.some((p) => matchSinglePathspec(path, p));
  return ok && !excludes.some((p) => matchSinglePathspec(path, p));
}

function classifyDiff(
  a: string | undefined,
  b: string | undefined,
  addCode: "A" | "?" | "!",
): " " | "A" | "M" | "D" | "?" | "!" {
  if (a === undefined && b !== undefined) return addCode;
  if (a !== undefined && b === undefined) return "D";
  if (a !== undefined && b !== undefined && a !== b) return "M";
  return " ";
}

export function computeWorkingStatus(state: RepoState): WorkingFileStatus[] {
  const wt = getActiveWorktree(state);
  const headTree = getHeadTree(state);
  const allPaths = new Set([
    ...Object.keys(headTree),
    ...Object.keys(wt.index),
    ...Object.keys(wt.workingTree),
  ]);
  const statuses: WorkingFileStatus[] = [];
  for (const path of [...allPaths].sort()) {
    const idx = wt.index[path];
    if (idx?.mode === "conflict") {
      statuses.push({ path, staged: "U", unstaged: "U", conflicted: true });
      continue;
    }
    const idxContent = idx?.mode === "normal" ? idx.content : undefined;
    const staged = classifyDiff(headTree[path], idxContent, "A") as WorkingFileStatus["staged"];
    const addMark = isIgnoredPath(path, state.gitignore) ? "!" : "?";
    const unstaged = classifyDiff(
      idxContent,
      wt.workingTree[path],
      addMark,
    ) as WorkingFileStatus["unstaged"];
    if (staged !== " " || unstaged !== " ") {
      statuses.push({ path, staged, unstaged, conflicted: false });
    }
  }
  return statuses;
}

export function isWorkingTreeDirty(state: RepoState, includeUntracked = false): boolean {
  return computeWorkingStatus(state).some(
    (s) =>
      s.conflicted ||
      s.staged !== " " ||
      s.unstaged === "M" ||
      s.unstaged === "D" ||
      (includeUntracked && s.unstaged === "?"),
  );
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
  const seed = Object.keys(params.tree)
    .sort()
    .map((k) => `${k}=${params.tree[k] ?? ""}`);
  let hash = computeShortHash([
    ...params.parents,
    params.message,
    author,
    String(state.counter),
    ...seed,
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
  if (INVALID_BRANCH_RE.test(name)) return false;
  return VALID_BRANCH_CHARS_RE.test(name);
}

function resolveUpstreamRef(state: RepoState, refPart: string): string | null {
  const branch = refPart === "HEAD" ? getHeadBranchName(state) : refPart;
  const upstream = branch ? state.branchUpstreams[branch] : undefined;
  return upstream ? resolveBaseRef(state, upstream) : null;
}

function resolveRemoteRef(state: RepoState, ref: string): string | null {
  const slashIdx = ref.indexOf("/");
  if (slashIdx <= 0) return null;
  return state.remotes[ref.slice(0, slashIdx)]?.tracking[ref.slice(slashIdx + 1)] ?? null;
}

function resolveHashPrefix(state: RepoState, ref: string): string | null {
  if (ref.length < 4 || !HEX_HASH_RE.test(ref)) return null;
  const matches = Object.keys(state.commits).filter((h) => h.startsWith(ref.toLowerCase()));
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

function resolveBaseRef(state: RepoState, ref: string): string | null {
  const specials: Record<string, string | null> = {
    HEAD: getHeadCommitHash(state),
    "@": getHeadCommitHash(state),
    ORIG_HEAD: state.origHead,
    MERGE_HEAD: state.mergeHead,
    CHERRY_PICK_HEAD: state.cherryPickHead,
    REBASE_HEAD: state.rebaseHead,
    FETCH_HEAD: state.fetchHead,
    BISECT_HEAD: state.bisect?.current ?? null,
  };
  if (Object.hasOwn(specials, ref)) return specials[ref] ?? null;
  if (ref === "@{u}" || ref === "@{upstream}") return resolveUpstreamRef(state, "HEAD");
  return (
    state.branches[ref] ??
    state.tags[ref]?.target ??
    resolveRemoteRef(state, ref) ??
    (state.commits[ref] ? ref : null) ??
    resolveHashPrefix(state, ref)
  );
}

function walkFirstParents(state: RepoState, hash: string, steps: number): string | null {
  let curr: string | null = hash;
  for (let s = 0; s < steps; s++) {
    curr = curr ? (state.commits[curr]?.parents[0] ?? null) : null;
    if (!curr) return null;
  }
  return curr;
}

function applyRevisionSuffix(state: RepoState, startHash: string, suffix: string): string | null {
  let current: string | null = startHash;
  let consumed = 0;
  for (const m of suffix.matchAll(/([~^])(\d*)/g)) {
    consumed += m[0].length;
    const num = m[2] ? Number.parseInt(m[2], 10) : 1;
    if (m[1] === "~") {
      current = walkFirstParents(state, current, num);
    } else if (num > 0) {
      current = state.commits[current]?.parents[num - 1] ?? null;
    }
    if (!current) return null;
  }
  return consumed === suffix.length ? current : null;
}

function resolveReflogRevision(
  state: RepoState,
  refPart: string,
  selector: string,
  suffix: string,
): string | null {
  const entries = refPart === "HEAD" ? state.reflog : (state.branchReflogs[refPart] ?? []);
  const baseHash =
    selector === "u" || selector === "upstream"
      ? resolveUpstreamRef(state, refPart)
      : (entries[Number.parseInt(selector, 10)]?.hash ?? null);
  if (!baseHash) return null;
  return suffix ? applyRevisionSuffix(state, baseHash, suffix) : baseHash;
}

function findCommitByMessage(state: RepoState, query: string): string | null {
  const q = query.toLowerCase();
  const match = Object.values(state.commits)
    .sort((a, b) => b.timestamp - a.timestamp)
    .find((c) => c.message.toLowerCase().includes(q));
  return match?.hash ?? null;
}

export function resolveRevision(state: RepoState, rawExpr: string): string | null {
  const expr = rawExpr.trim();
  if (!expr) return null;
  if (expr === "-")
    return state.previousBranch ? (state.branches[state.previousBranch] ?? null) : null;
  if (expr.startsWith(":/")) return findCommitByMessage(state, expr.slice(2));
  const reflogMatch = REFLOG_REV_RE.exec(expr);
  if (reflogMatch) {
    return resolveReflogRevision(
      state,
      reflogMatch[1] ?? "",
      reflogMatch[2] ?? "",
      reflogMatch[3] ?? "",
    );
  }
  const splitMatch = SPLIT_REV_RE.exec(expr);
  if (splitMatch) {
    const baseHash = resolveBaseRef(state, splitMatch[1] ?? "");
    return baseHash ? applyRevisionSuffix(state, baseHash, splitMatch[2] ?? "") : null;
  }
  return resolveBaseRef(state, expr);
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
    for (const p of node.parents) if (!reachable.has(p)) stack.push(p);
  }
  return reachable;
}

export function getAncestorsSet(state: RepoState, startHash: string): Set<string> {
  return getReachableCommits(state, [startHash]);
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
  const queue = [hashB];
  while (queue.length > 0) {
    const curr = queue.shift();
    if (!curr || visited.has(curr)) continue;
    visited.add(curr);
    if (ancestorsA.has(curr)) return curr;
    for (const p of state.commits[curr]?.parents ?? []) queue.push(p);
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
  const seen = new Set<string>();
  let curr: string | null = toInclusive;
  while (curr && !excluded.has(curr) && !seen.has(curr)) {
    seen.add(curr);
    chain.push(curr);
    curr = state.commits[curr]?.parents[0] ?? null;
  }
  return chain.reverse();
}

export function getAllReferencedRoots(state: RepoState): string[] {
  const roots = new Set<string>(Object.values(state.branches));
  const headHash = getHeadCommitHash(state);
  if (headHash) roots.add(headHash);
  for (const tag of Object.values(state.tags)) roots.add(tag.target);
  for (const r of Object.values(state.remotes)) {
    for (const h of Object.values(r.tracking)) roots.add(h);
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
  const local = getAncestorsSet(state, localHash);
  const upstream = getAncestorsSet(state, upstreamHash);
  let ahead = 0;
  let behind = 0;
  for (const h of local) if (!upstream.has(h)) ahead++;
  for (const h of upstream) if (!local.has(h)) behind++;
  return { ahead, behind };
}

export function updateHeadPointer(state: RepoState, nextHead: HeadState): void {
  getActiveWorktree(state).head = nextHead;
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
  const state: RepoState = {
    commits: createSafeRecord<CommitNode>(),
    branches: createSafeRecord<string>(),
    branchUpstreams: createSafeRecord<string>(),
    tags: createSafeRecord<TagEntry>(),
    remotes: createSafeRecord<RemoteState>(),
    config: createSafeRecord<string>([
      ["user.name", "Intern #4091"],
      ["user.email", "intern4091@heavig.corp"],
      ["init.defaultbranch", defaultBranch],
      ["merge.conflictstyle", "merge"],
      ["rerere.enabled", "false"],
      ["pull.rebase", "false"],
      ["rebase.autosquash", "false"],
      ["rebase.autostash", "false"],
    ]),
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
  const src = options.initialFiles ?? {
    "README.md": "# heavig/providence-365\nCognitive substrate for quarterly earnings alignment.\n",
  };
  for (const key of Object.keys(src)) {
    const clean = normalizeVirtualPath(key);
    const val = src[key];
    if (clean && val !== undefined) files[clean] = val;
  }

  const root = createCommitObject(state, {
    parents: [],
    tree: files,
    message: options.initialMessage ?? "chore: bootstrap providence-365 monorepo",
    author: options.author ?? "Maren Vance",
    email: options.email ?? "mvance@heavig.corp",
    testStatus: "pass",
  });

  setBranchTip(state, defaultBranch, root.hash);
  state.worktrees.main = {
    id: "main",
    path: "/repo/providence-365",
    head: { type: "branch", name: defaultBranch },
    workingTree: cloneStringRecord(files),
    index: buildIndexFromTree(files),
  };
  recordReflog(state, root.hash, "commit (initial)", root.message, defaultBranch);

  if (options.withRemote !== false) {
    state.remotes.origin = {
      name: "origin",
      url: options.remoteUrl ?? "https://git.heavig.corp/providence-365.git",
      branches: createSafeRecord<string>([[defaultBranch, root.hash]]),
      tags: createSafeRecord<string>(),
      tracking: createSafeRecord<string>([[defaultBranch, root.hash]]),
    };
    state.branchUpstreams[defaultBranch] = `origin/${defaultBranch}`;
  }
  return state;
}
