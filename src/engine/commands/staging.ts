import { createSafeRecord } from "../../security/safe-keys";
import { applySelectedHunks, buildDiffHunks } from "../diff";
import { computeConflictFingerprint } from "../hash";
import { getFlagBool, getFlagString, type ParsedCommand } from "../parser";
import {
  buildIndexFromTree,
  cloneIndexRecord,
  cloneRepoState,
  cloneStringRecord,
  computeWorkingStatus,
  createCommitObject,
  getActiveWorktree,
  getConflictedPaths,
  getHeadBranchName,
  getHeadCommitHash,
  getHeadTree,
  hasConflicts,
  isIgnoredPath,
  matchesPathspec,
  recordReflog,
  resolveRevision,
  safePath,
  setBranchTip,
  treeFromIndex,
} from "../repo-helpers";
import type { ExecutionResult, GraphAnimationEvent, RepoState, TerminalLine } from "../types";
import { err, line, ok } from "./shared";

function recordRerereIfEnabled(state: RepoState, path: string, resolvedContent: string): void {
  if (state.config["rerere.enabled"] !== "true") return;
  const wt = getActiveWorktree(state);
  const idxEntry = wt.index[path];
  if (idxEntry?.mode !== "conflict") return;
  const fp = computeConflictFingerprint(idxEntry.base, idxEntry.ours, idxEntry.theirs);
  state.rerere[fp] = {
    fingerprint: fp,
    path,
    preimage: state.rerere[fp]?.preimage ?? wt.workingTree[path] ?? "",
    postimage: resolvedContent,
    resolved: true,
  };
}

function openPatchStager(state: RepoState, targets: string[]): ExecutionResult {
  const wt = getActiveWorktree(state);
  const candidate =
    targets[0] && targets[0] !== "."
      ? safePath(targets[0])
      : (computeWorkingStatus(state).find((s) => !s.conflicted && s.unstaged === "M")?.path ??
        null);
  if (!candidate)
    return ok(state, [line("No modified files with unstaged hunks to patch-stage.", "muted")]);
  const workContent = wt.workingTree[candidate];
  if (workContent === undefined)
    return err(state, `fatal: pathspec '${candidate}' did not match any files`);
  const idxEntry = wt.index[candidate];
  const baseContent = idxEntry?.mode === "normal" ? idxEntry.content : "";
  const hunks = buildDiffHunks(baseContent, workContent, 2);
  if (hunks.length === 0) return ok(state, [line(`No unstaged hunks in '${candidate}'.`, "muted")]);
  return ok(
    state,
    [
      line(
        `Interactive patch staging opened for '${candidate}' (${hunks.length} hunks).`,
        "accent",
      ),
    ],
    [],
    {
      uiAction: { type: "open-patch-stager", path: candidate, hunks },
    },
  );
}

const CONFLICT_MARKER_MULTILINE_RE = /^(<{7}|={7}|>{7})/m;
const STASH_INDEX_RE = /stash@\{(\d+)\}/;

function stageConflictResolution(
  next: RepoState,
  path: string,
  inWork: string,
  dryRun: boolean,
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): string | null {
  if (CONFLICT_MARKER_MULTILINE_RE.test(inWork))
    return `error: '${path}' still contains unresolved conflict markers`;
  if (dryRun) {
    out.push(line(`add '${path}'`, "muted"));
    return null;
  }
  recordRerereIfEnabled(next, path, inWork);
  getActiveWorktree(next).index[path] = { mode: "normal", content: inWork };
  events.push({ type: "conflict-resolved", path });
  if (next.config["rerere.enabled"] === "true")
    out.push(line(`Recorded resolution for '${path}'.`, "accent"));
  return null;
}

interface AddOptions {
  all: boolean;
  update: boolean;
  dryRun: boolean;
  force: boolean;
  intentToAdd: boolean;
  targets: string[];
}

function stageWorkingFile(
  state: RepoState,
  next: RepoState,
  path: string,
  inWork: string,
  opts: AddOptions,
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): ExecutionResult | undefined {
  const wt = getActiveWorktree(next);
  const inIndex = wt.index[path];
  if (inIndex?.mode === "conflict") {
    const conflictErr = stageConflictResolution(next, path, inWork, opts.dryRun, out, events);
    if (conflictErr) {
      return err(
        state,
        conflictErr,
        "Resolve the conflict markers first (use the Conflict Resolver or 'resolve <file> --ours|--theirs|--both'), then run 'git add'.",
      );
    }
    return undefined;
  }
  if (opts.dryRun) {
    out.push(line(`add '${path}'`, "muted"));
    return undefined;
  }
  wt.index[path] = {
    mode: "normal",
    content: opts.intentToAdd && inIndex === undefined ? "" : inWork,
  };
  return undefined;
}

function stageSinglePath(
  state: RepoState,
  next: RepoState,
  path: string,
  opts: AddOptions,
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): { matched: boolean; error?: ExecutionResult } {
  const wt = getActiveWorktree(next);
  const inWork = wt.workingTree[path];
  const inIndex = wt.index[path];
  if (opts.update && inIndex === undefined) return { matched: false };
  if (
    inWork !== undefined &&
    inIndex === undefined &&
    isIgnoredPath(path, next.gitignore) &&
    !opts.force
  ) {
    if (!opts.targets.includes(path)) return { matched: false };
    return {
      matched: false,
      error: err(
        state,
        `The following paths are ignored by one of your .gitignore files:\n${path}\nhint: Use -f if you really want to add them.`,
        "Pass -f (--force) to intentionally stage a .gitignore-matched file.",
      ),
    };
  }
  if (inWork === undefined) {
    if (inIndex !== undefined) {
      if (opts.dryRun) out.push(line(`remove '${path}'`, "muted"));
      else delete wt.index[path];
    }
    return { matched: true };
  }
  const error = stageWorkingFile(state, next, path, inWork, opts, out, events);
  return error ? { matched: true, error } : { matched: true };
}

function stageMatchingPaths(
  state: RepoState,
  next: RepoState,
  opts: AddOptions,
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): { matchedAny: boolean; error?: ExecutionResult } {
  const wt = getActiveWorktree(next);
  const matchAll = (opts.all || opts.update) && opts.targets.length === 0;
  const allPaths = [...new Set([...Object.keys(wt.workingTree), ...Object.keys(wt.index)])].sort();
  let matchedAny = false;
  for (const path of allPaths) {
    if (!matchAll && !matchesPathspec(path, opts.targets)) continue;
    const step = stageSinglePath(state, next, path, opts, out, events);
    if (step.error) return { matchedAny, error: step.error };
    if (step.matched) matchedAny = true;
  }
  return { matchedAny };
}

export function runAdd(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const targets = [...parsed.args, ...parsed.pathspecs];
  if (getFlagBool(parsed, "patch")) return openPatchStager(state, targets);
  const opts: AddOptions = {
    all: getFlagBool(parsed, "all"),
    update: getFlagBool(parsed, "update"),
    dryRun: getFlagBool(parsed, "dry-run"),
    force: getFlagBool(parsed, "force"),
    intentToAdd: getFlagBool(parsed, "intent-to-add"),
    targets,
  };
  if (!opts.all && !opts.update && targets.length === 0) {
    return err(
      state,
      "Nothing specified, nothing added.",
      "Specify a file path, '.', '-A', '-u', or '-p' for hunk-by-hunk staging.",
    );
  }
  const next = cloneRepoState(state);
  const events: GraphAnimationEvent[] = [];
  const out: TerminalLine[] = [];
  const { matchedAny, error } = stageMatchingPaths(state, next, opts, out, events);
  if (error) return error;
  if (!matchedAny && targets.length > 0 && !opts.all && !opts.update) {
    return err(state, `fatal: pathspec '${targets[0]}' did not match any files`);
  }
  return ok(opts.dryRun ? state : next, out, opts.dryRun ? [] : events);
}

export function applyPatchHunkSelection(
  state: RepoState,
  path: string,
  selectedHunkIds: string[],
): ExecutionResult {
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const workContent = wt.workingTree[path];
  if (workContent === undefined)
    return err(state, `fatal: path '${path}' not found in working tree`);
  const idxEntry = wt.index[path];
  const baseContent = idxEntry?.mode === "normal" ? idxEntry.content : "";
  wt.index[path] = {
    mode: "normal",
    content: applySelectedHunks(baseContent, workContent, new Set(selectedHunkIds)),
  };
  return ok(next, [
    line(
      `Staged ${selectedHunkIds.length} hunk(s) of '${path}'. Unselected changes remain in the working tree.`,
      "success",
    ),
  ]);
}

function buildFixupMessage(
  next: RepoState,
  fixupTarget: string | undefined,
  squashTarget: string | undefined,
  baseMsg: string | undefined,
): string | { error: string } {
  const ref = fixupTarget ?? squashTarget ?? "";
  const hash = resolveRevision(next, ref);
  const target = hash ? next.commits[hash] : undefined;
  if (!target) {
    return {
      error: `fatal: could not lookup commit '${ref}' for --${fixupTarget ? "fixup" : "squash"}`,
    };
  }
  const subj = target.message.split("\n")[0] ?? "";
  if (fixupTarget) return `fixup! ${subj}`;
  return `squash! ${subj}${baseMsg ? `\n\n${baseMsg}` : ""}`;
}

function fallbackCommitMessage(
  next: RepoState,
  parsed: ParsedCommand,
  headHash: string | null,
): string | null {
  if ((getFlagBool(parsed, "amend") || getFlagBool(parsed, "no-edit")) && headHash) {
    return next.commits[headHash]?.message ?? "";
  }
  return next.operation.type === "merging" ? next.operation.message : null;
}

function resolveCommitMessage(
  next: RepoState,
  parsed: ParsedCommand,
  headHash: string | null,
): string | { error: string; tip?: string } {
  let message = getFlagString(parsed, "message");
  const fixupTarget = getFlagString(parsed, "fixup");
  const squashTarget = getFlagString(parsed, "squash");
  if (fixupTarget || squashTarget) {
    const built = buildFixupMessage(next, fixupTarget, squashTarget, message);
    if (typeof built !== "string") return built;
    message = built;
  }
  if (!message) {
    const fallback = fallbackCommitMessage(next, parsed, headHash);
    if (fallback === null) {
      return {
        error: "Aborting commit due to empty commit message.",
        tip: 'Pass -m "your message", or use --amend --no-edit to reuse the previous commit message.',
      };
    }
    message = fallback;
  }
  if (getFlagBool(parsed, "signoff")) {
    const signer = `${next.config["user.name"] ?? "Intern #4091"} <${next.config["user.email"] ?? "intern4091@heavig.corp"}>`;
    if (!message.includes(`Signed-off-by: ${signer}`))
      message = `${message}\n\nSigned-off-by: ${signer}`;
  }
  return message;
}

function stageAllTracked(wt: ReturnType<typeof getActiveWorktree>): void {
  for (const path of Object.keys(wt.index)) {
    const work = wt.workingTree[path];
    if (work === undefined) delete wt.index[path];
    else wt.index[path] = { mode: "normal", content: work };
  }
}

function computeCommitParents(next: RepoState, headHash: string | null, amend: boolean): string[] {
  if (amend && headHash) return [...(next.commits[headHash]?.parents ?? [])];
  if (next.operation.type === "merging" && !next.operation.squash) {
    return headHash ? [headHash, next.operation.theirsHash] : [next.operation.theirsHash];
  }
  return headHash ? [headHash] : [];
}

function checkCommitPolicy(
  state: RepoState,
  next: RepoState,
  branch: string | null,
  amend: boolean,
  noVerify: boolean,
  msg: string,
): ExecutionResult | null {
  if (branch && next.protectedBranches.includes(branch) && !amend && !noVerify) {
    return err(
      state,
      `PROVIDENCE-GATE: Direct commits to protected branch '${branch}' are blocked by Corporate Alignment Policy 4.2.`,
      "Create and switch to a feature branch first with 'git switch -c <branch-name>'.",
    );
  }
  if (next.requireSignoff && !msg.includes("Signed-off-by:") && !noVerify) {
    return err(
      state,
      "PROVIDENCE-GATE: Missing Signed-off-by trailer required by Heavig Legal Compliance.",
      "Re-run git commit with -s (--signoff) to append your Signed-off-by trailer.",
    );
  }
  return null;
}

export function runCommit(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (hasConflicts(state)) {
    return err(
      state,
      `error: Committing is not possible because you have unmerged files: ${getConflictedPaths(state).join(", ")}`,
      "Resolve each conflicted file and stage it with 'git add' before committing.",
    );
  }
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const branch = getHeadBranchName(next);
  const headHash = getHeadCommitHash(next);
  const amend = getFlagBool(parsed, "amend");
  const noVerify = getFlagBool(parsed, "no-verify");

  if (getFlagBool(parsed, "all")) stageAllTracked(wt);
  const msgRes = resolveCommitMessage(next, parsed, headHash);
  if (typeof msgRes !== "string") return err(state, msgRes.error, msgRes.tip);
  const blocked = checkCommitPolicy(state, next, branch, amend, noVerify, msgRes);
  if (blocked) return blocked;

  const indexTree = treeFromIndex(wt.index);
  const isEmpty =
    treesEqual(getHeadTree(next), indexTree) &&
    !getFlagBool(parsed, "allow-empty") &&
    !amend &&
    next.operation.type !== "merging";
  if (isEmpty) {
    return err(
      state,
      "nothing to commit (use 'git add' to stage changes, or '--allow-empty')",
      "Stage modified or new files with 'git add <file>' first, or check 'git status -sb'.",
    );
  }
  if (getFlagBool(parsed, "dry-run")) {
    return ok(state, [
      line(`Dry run: would commit '${msgRes.split("\n")[0]}' on ${branch ?? "HEAD"}`, "muted"),
    ]);
  }
  const parents = computeCommitParents(next, headHash, amend);
  const commit = createCommitObject(next, {
    parents,
    tree: indexTree,
    message: msgRes,
    author: getFlagString(parsed, "author") ?? next.config["user.name"] ?? "Intern #4091",
    testStatus: "pass",
  });
  if (branch) setBranchTip(next, branch, commit.hash);
  else wt.head = { type: "detached", commit: commit.hash };
  if (next.operation.type === "merging") {
    next.operation = { type: "idle" };
    next.mergeHead = null;
  }
  const subj = commit.message.split("\n")[0] ?? "";
  recordReflog(next, commit.hash, amend ? "commit (amend)" : "commit", subj, branch);
  return ok(
    next,
    [line(`[${branch ?? "detached HEAD"} ${commit.hash}] ${subj}`, "success")],
    [{ type: "commit-created", hash: commit.hash, parents, branch }],
  );
}

export function treesEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keysA = Object.keys(a);
  return keysA.length === Object.keys(b).length && keysA.every((k) => a[k] === b[k]);
}

export function runRm(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const targets = [...parsed.args, ...parsed.pathspecs];
  if (targets.length === 0) return err(state, "usage: git rm [--cached] [-f] [-r] [-n] <file>...");
  const cached = getFlagBool(parsed, "cached");
  const dryRun = getFlagBool(parsed, "dry-run");
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const matched = Object.keys(wt.index)
    .sort()
    .filter((p) => matchesPathspec(p, targets));
  if (matched.length === 0)
    return err(state, `fatal: pathspec '${targets[0]}' did not match any tracked files`);
  if (!dryRun) {
    for (const p of matched) {
      delete wt.index[p];
      if (!cached) delete wt.workingTree[p];
    }
  }
  return ok(
    dryRun ? state : next,
    matched.map((p) => line(`rm '${p}'`, "muted")),
  );
}

export function runMv(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (parsed.args.length < 2) return err(state, "usage: git mv [-f] [-n] <source> <destination>");
  const src = safePath(parsed.args[0] ?? "");
  const dst = safePath(parsed.args[1] ?? "");
  if (!src || !dst) return err(state, "fatal: invalid source or destination path");
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const content = wt.workingTree[src];
  if (content === undefined || wt.index[src] === undefined)
    return err(state, `fatal: bad source, source=${src}, destination=${dst}`);
  if (wt.workingTree[dst] !== undefined && !getFlagBool(parsed, "force")) {
    return err(state, `fatal: destination exists, source=${src}, destination=${dst}`);
  }
  const dryRun = getFlagBool(parsed, "dry-run");
  if (!dryRun) {
    delete wt.workingTree[src];
    delete wt.index[src];
    wt.workingTree[dst] = content;
    wt.index[dst] = { mode: "normal", content };
  }
  return ok(dryRun ? state : next, [line(`Renaming ${src} to ${dst}`, "muted")]);
}

function writeOptionalTreeSlot(
  tree: Record<string, string>,
  path: string,
  val: string | undefined,
): void {
  if (val === undefined) delete tree[path];
  else tree[path] = val;
}

function restorePath(
  next: RepoState,
  path: string,
  sourceTree: Record<string, string> | null,
  opts: { staged: boolean; worktree: boolean; ours: boolean; theirs: boolean },
): boolean {
  const wt = getActiveWorktree(next);
  const idxEntry = wt.index[path];
  if ((opts.ours || opts.theirs) && idxEntry?.mode === "conflict") {
    const chosen = opts.ours ? idxEntry.ours : idxEntry.theirs;
    writeOptionalTreeSlot(wt.workingTree, path, chosen ?? undefined);
    return true;
  }
  if (opts.staged) {
    const val = (sourceTree ?? getHeadTree(next))[path];
    if (val === undefined) delete wt.index[path];
    else wt.index[path] = { mode: "normal", content: val };
  }
  if (opts.worktree) {
    writeOptionalTreeSlot(wt.workingTree, path, (sourceTree ?? treeFromIndex(wt.index))[path]);
  }
  return opts.staged || opts.worktree;
}

export function runRestore(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const targets = [...parsed.args, ...parsed.pathspecs];
  if (targets.length === 0) return err(state, "fatal: you must specify path(s) to restore");
  const next = cloneRepoState(state);
  const sourceRef = getFlagString(parsed, "source");
  let sourceTree: Record<string, string> | null = null;
  if (sourceRef) {
    const hash = resolveRevision(next, sourceRef);
    if (!hash) return err(state, `fatal: could not resolve ${sourceRef}`);
    sourceTree = next.commits[hash]?.tree ?? {};
  }
  const wt = getActiveWorktree(next);
  const candidates = new Set([
    ...Object.keys(wt.workingTree),
    ...Object.keys(wt.index),
    ...Object.keys(sourceTree ?? getHeadTree(next)),
  ]);
  const staged = getFlagBool(parsed, "staged");
  const opts = {
    staged,
    worktree: getFlagBool(parsed, "worktree") || !staged,
    ours: getFlagBool(parsed, "ours"),
    theirs: getFlagBool(parsed, "theirs"),
  };
  let restored = 0;
  for (const path of [...candidates].sort()) {
    if (matchesPathspec(path, targets) && restorePath(next, path, sourceTree, opts)) restored++;
  }
  return restored === 0
    ? err(state, `error: pathspec '${targets[0]}' did not match any file(s) known to git`)
    : ok(next);
}

export function runClean(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const dryRun = getFlagBool(parsed, "dry-run");
  if (!dryRun && !getFlagBool(parsed, "force")) {
    return err(
      state,
      "fatal: clean.requireForce defaults to true and neither -n nor -f given; refusing to clean",
      "Preview untracked removals with 'git clean -nd', then delete with 'git clean -fd'.",
    );
  }
  const includeIgnored = getFlagBool(parsed, "include-ignored");
  const onlyIgnored = getFlagBool(parsed, "only-ignored");
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const out: TerminalLine[] = [];
  for (const path of Object.keys(wt.workingTree).sort()) {
    if (wt.index[path] !== undefined) continue;
    const ignored = isIgnoredPath(path, next.gitignore);
    if ((onlyIgnored && !ignored) || (!includeIgnored && !onlyIgnored && ignored)) continue;
    if (dryRun) out.push(line(`Would remove ${path}`, "warning"));
    else {
      delete wt.workingTree[path];
      out.push(line(`Removing ${path}`, "muted"));
    }
  }
  return ok(dryRun ? state : next, out);
}

function parseStashIndex(ref?: string): number {
  if (!ref) return 0;
  const m = STASH_INDEX_RE.exec(ref);
  const num = Number.parseInt(m?.[1] ?? ref, 10);
  return Number.isNaN(num) ? 0 : num;
}

function stashApplyOrPop(
  state: RepoState,
  parsed: ParsedCommand,
  sub: "apply" | "pop" | "branch",
): ExecutionResult {
  const next = cloneRepoState(state);
  const idx = parseStashIndex(sub === "branch" ? parsed.args[2] : parsed.args[1]);
  const entry = next.stash[idx];
  if (!entry) return err(state, "error: No stash entries found.");
  const wt = getActiveWorktree(next);
  if (sub === "branch") {
    const branchName = parsed.args[1];
    if (!branchName) return err(state, "usage: git stash branch <branchname> [<stash>]");
    setBranchTip(next, branchName, entry.parentHash);
    wt.head = { type: "branch", name: branchName };
  }
  Object.assign(wt.workingTree, entry.workingTree, entry.untracked);
  const parentTree = next.commits[entry.parentHash]?.tree ?? {};
  for (const [path, item] of Object.entries(entry.index)) {
    if (item.mode === "normal" && parentTree[path] !== item.content) wt.index[path] = { ...item };
  }
  if (sub !== "apply") next.stash.splice(idx, 1);
  const verb = sub === "apply" ? "Applied" : "Dropped";
  return ok(
    next,
    [line(`${verb} stash@{${idx}} (${entry.message})`, "success")],
    [{ type: "stash-popped", count: next.stash.length }],
  );
}

function collectStashFiles(
  next: RepoState,
  includeUntracked: boolean,
  includeAll: boolean,
): { savedWork: Record<string, string>; untracked: Record<string, string> } {
  const wt = getActiveWorktree(next);
  const untracked = createSafeRecord<string>();
  const savedWork = createSafeRecord<string>();
  for (const [path, content] of Object.entries(wt.workingTree)) {
    if (wt.index[path] !== undefined) {
      savedWork[path] = content;
    } else if (includeAll || (includeUntracked && !isIgnoredPath(path, next.gitignore))) {
      untracked[path] = content;
      delete wt.workingTree[path];
    }
  }
  return { savedWork, untracked };
}

function resetWorktreeAfterStash(next: RepoState, keepIndex: boolean): void {
  const wt = getActiveWorktree(next);
  if (keepIndex) {
    Object.assign(wt.workingTree, treeFromIndex(wt.index));
    return;
  }
  const headTree = getHeadTree(next);
  const keptUntracked = createSafeRecord<string>();
  for (const [p, v] of Object.entries(wt.workingTree)) {
    if (wt.index[p] === undefined) keptUntracked[p] = v;
  }
  wt.workingTree = { ...cloneStringRecord(headTree), ...keptUntracked };
  wt.index = buildIndexFromTree(headTree);
}

function stashPush(state: RepoState, parsed: ParsedCommand, sub: "push" | "save"): ExecutionResult {
  const includeUntracked = getFlagBool(parsed, "include-untracked");
  const includeAll = getFlagBool(parsed, "all");
  const statuses = computeWorkingStatus(state);
  const hasTracked = statuses.some(
    (s) => s.staged !== " " || s.unstaged === "M" || s.unstaged === "D",
  );
  const hasUntracked = statuses.some(
    (s) => s.unstaged === "?" || (includeAll && s.unstaged === "!"),
  );
  if (!hasTracked && !(hasUntracked && (includeUntracked || includeAll))) {
    return ok(state, [line("No local changes to save", "muted")]);
  }
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const headHash = getHeadCommitHash(next) ?? "";
  const branch = getHeadBranchName(next) ?? "(no branch)";
  const { savedWork, untracked } = collectStashFiles(next, includeUntracked, includeAll);
  const customMsg =
    getFlagString(parsed, "message") ?? (sub === "save" ? parsed.args[1] : undefined);
  const message = customMsg ? `On ${branch}: ${customMsg}` : `WIP on ${branch}: ${headHash}`;
  next.counter += 1;
  next.stash.unshift({
    id: next.counter,
    message,
    branch,
    parentHash: headHash,
    workingTree: savedWork,
    index: cloneIndexRecord(wt.index),
    untracked,
  });
  resetWorktreeAfterStash(next, getFlagBool(parsed, "keep-index"));
  return ok(
    next,
    [line(`Saved working directory and index state ${message}`, "success")],
    [{ type: "stash-pushed", count: next.stash.length }],
  );
}

function stashShow(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const entry = state.stash[0];
  if (!entry) return err(state, "No stash entries found.");
  const parentTree = state.commits[entry.parentHash]?.tree ?? {};
  const tone = getFlagBool(parsed, "patch") ? "accent" : "default";
  return ok(
    state,
    Object.keys(entry.workingTree)
      .filter((p) => entry.workingTree[p] !== parentTree[p])
      .map((p) => line(` ${p}`, tone)),
  );
}

function stashDrop(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const next = cloneRepoState(state);
  const idx = parseStashIndex(parsed.args[1]);
  const removed = next.stash.splice(idx, 1)[0];
  return removed
    ? ok(
        next,
        [line(`Dropped stash@{${idx}} (${removed.message})`, "muted")],
        [{ type: "stash-popped", count: next.stash.length }],
      )
    : err(state, `error: stash@{${idx}} is not a valid reference`);
}

const STASH_SUBS: Record<string, (state: RepoState, parsed: ParsedCommand) => ExecutionResult> = {
  list: (state) =>
    ok(
      state,
      state.stash.map((e, i) => line(`stash@{${i}}: ${e.message}`, "default")),
    ),
  show: stashShow,
  clear: (state) => {
    const next = cloneRepoState(state);
    next.stash = [];
    return ok(next);
  },
  drop: stashDrop,
  apply: (s, p) => stashApplyOrPop(s, p, "apply"),
  pop: (s, p) => stashApplyOrPop(s, p, "pop"),
  branch: (s, p) => stashApplyOrPop(s, p, "branch"),
  push: (s, p) => stashPush(s, p, "push"),
  save: (s, p) => stashPush(s, p, "save"),
};

export function runStash(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0] ?? "push";
  const handler = STASH_SUBS[sub];
  return handler ? handler(state, parsed) : err(state, `error: unknown stash subcommand '${sub}'`);
}
