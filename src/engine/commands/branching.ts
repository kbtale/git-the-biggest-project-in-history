import { createSafeRecord } from "../../security/safe-keys";
import { mergeFileThreeWay } from "../diff";
import { computeConflictFingerprint } from "../hash";
import { getFlagBool, getFlagString, type ParsedCommand } from "../parser";
import {
  buildIndexFromTree,
  cloneRepoState,
  cloneStringRecord,
  createCommitObject,
  findMergeBase,
  getActiveWorktree,
  getAheadBehind,
  getConflictedPaths,
  getFirstParentChain,
  getHeadBranchName,
  getHeadCommitHash,
  getHeadTree,
  hasConflicts,
  isAncestor,
  isValidBranchName,
  isWorkingTreeDirty,
  recordReflog,
  resolveRevision,
  safePath,
  setBranchTip,
  treeFromIndex,
} from "../repo-helpers";
import type {
  CommitNode,
  ExecutionResult,
  GraphAnimationEvent,
  RepoState,
  TerminalLine,
  WorktreeState,
} from "../types";
import { err, line, ok } from "./shared";

export interface TreeMergeOutput {
  conflictedPaths: string[];
  rerereReplayed: string[];
  mergedTree: Record<string, string>;
}

function writeMergedSlot(
  wt: WorktreeState,
  mergedTree: Record<string, string>,
  path: string,
  val: string | null,
): void {
  if (val !== null) {
    mergedTree[path] = val;
    wt.workingTree[path] = val;
    wt.index[path] = { mode: "normal", content: val };
    return;
  }
  delete wt.workingTree[path];
  delete wt.index[path];
}

function handleConflictedSlot(
  state: RepoState,
  path: string,
  base: string | null,
  ours: string | null,
  theirs: string | null,
  oursLabel: string,
  theirsLabel: string,
  mergedText: string,
  out: TreeMergeOutput,
): void {
  const wt = getActiveWorktree(state);
  const rerereOn = state.config["rerere.enabled"] === "true";
  const fp = computeConflictFingerprint(base, ours, theirs);
  const cached = rerereOn ? state.rerere[fp] : undefined;
  wt.index[path] = { mode: "conflict", base, ours, theirs, oursLabel, theirsLabel };
  out.conflictedPaths.push(path);
  if (cached?.resolved && cached.postimage !== null) {
    out.mergedTree[path] = cached.postimage;
    wt.workingTree[path] = cached.postimage;
    out.rerereReplayed.push(path);
    return;
  }
  if (rerereOn && !state.rerere[fp]) {
    state.rerere[fp] = {
      fingerprint: fp,
      path,
      preimage: mergedText,
      postimage: null,
      resolved: false,
    };
  }
  wt.workingTree[path] = mergedText;
}

export function applyThreeWayTreeMerge(
  state: RepoState,
  baseTree: Record<string, string>,
  oursTree: Record<string, string>,
  theirsTree: Record<string, string>,
  oursLabel: string,
  theirsLabel: string,
  strategyOption?: "ours" | "theirs",
): TreeMergeOutput {
  const wt = getActiveWorktree(state);
  const allPaths = new Set([
    ...Object.keys(baseTree),
    ...Object.keys(oursTree),
    ...Object.keys(theirsTree),
  ]);
  const conflictStyle = state.config["merge.conflictstyle"] ?? "merge";
  const out: TreeMergeOutput = {
    conflictedPaths: [],
    rerereReplayed: [],
    mergedTree: createSafeRecord<string>(),
  };

  for (const path of [...allPaths].sort()) {
    const base = baseTree[path] ?? null;
    const ours = oursTree[path] ?? null;
    const theirs = theirsTree[path] ?? null;
    if (ours === theirs || theirs === base) {
      writeMergedSlot(wt, out.mergedTree, path, ours);
      continue;
    }
    if (ours === base) {
      writeMergedSlot(wt, out.mergedTree, path, theirs);
      continue;
    }
    const res = mergeFileThreeWay(base, ours, theirs, oursLabel, theirsLabel, {
      ...(strategyOption ? { strategyOption } : {}),
      conflictStyle,
    });
    if (!res.hasConflict) {
      writeMergedSlot(wt, out.mergedTree, path, res.merged);
      continue;
    }
    handleConflictedSlot(state, path, base, ours, theirs, oursLabel, theirsLabel, res.merged, out);
  }
  return out;
}

export function applyWorktreeCheckout(state: RepoState, targetTree: Record<string, string>): void {
  const wt = getActiveWorktree(state);
  const headTree = getHeadTree(state);
  const untracked = createSafeRecord<string>();
  for (const path of Object.keys(wt.workingTree)) {
    const val = wt.workingTree[path];
    if (val !== undefined && headTree[path] === undefined && wt.index[path] === undefined) {
      untracked[path] = val;
    }
  }
  wt.workingTree = { ...cloneStringRecord(targetTree), ...untracked };
  wt.index = buildIndexFromTree(targetTree);
}

function advanceHead(state: RepoState, hash: string): void {
  const branch = getHeadBranchName(state);
  if (branch) setBranchTip(state, branch, hash);
  else getActiveWorktree(state).head = { type: "detached", commit: hash };
}

function commitIndex(
  state: RepoState,
  message: string,
  action: string,
  parents: string[],
  testStatus: CommitNode["testStatus"] = "pass",
): { commit: CommitNode; event: GraphAnimationEvent; summary: TerminalLine } {
  const wt = getActiveWorktree(state);
  const branch = getHeadBranchName(state);
  const commit = createCommitObject(state, {
    parents,
    tree: treeFromIndex(wt.index),
    message,
    testStatus,
  });
  advanceHead(state, commit.hash);
  const subject = message.split("\n")[0] ?? "";
  recordReflog(state, commit.hash, action, subject, branch);
  return {
    commit,
    event: { type: "commit-created", hash: commit.hash, parents, branch },
    summary: line(`[${branch ?? "HEAD"} ${commit.hash}] ${subject}`, "success"),
  };
}

function deleteBranches(state: RepoState, targets: string[], force: boolean): ExecutionResult {
  if (targets.length === 0) return err(state, "fatal: branch name required");
  const next = cloneRepoState(state);
  const active = getHeadBranchName(next);
  const headHash = getHeadCommitHash(next);
  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];
  for (const target of targets) {
    if (target === active)
      return err(state, `error: Cannot delete branch '${target}' checked out at active worktree`);
    const tip = next.branches[target];
    if (!tip) return err(state, `error: branch '${target}' not found.`);
    if (!force && headHash && !isAncestor(next, tip, headHash)) {
      return err(
        state,
        `error: The branch '${target}' is not fully merged.\nIf you are sure you want to delete it, run 'git branch -D ${target}'.`,
        "Use -d for merged branches, or -D to force-delete unmerged branches.",
      );
    }
    delete next.branches[target];
    delete next.branchUpstreams[target];
    out.push(line(`Deleted branch ${target} (was ${tip}).`, "success"));
    events.push({ type: "branch-deleted", name: target });
  }
  return ok(next, out, events);
}

function renameBranch(state: RepoState, args: string[], force: boolean): ExecutionResult {
  const next = cloneRepoState(state);
  const active = getHeadBranchName(next);
  const oldName = args.length >= 2 ? (args[0] ?? "") : (active ?? "");
  const newName = args.length >= 2 ? (args[1] ?? "") : (args[0] ?? "");
  if (!oldName || !newName || !isValidBranchName(newName))
    return err(state, "fatal: invalid branch name for rename");
  const tip = next.branches[oldName];
  if (!tip) return err(state, `error: refname refs/heads/${oldName} not found`);
  if (next.branches[newName] && !force)
    return err(state, `fatal: A branch named '${newName}' already exists.`);
  delete next.branches[oldName];
  setBranchTip(next, newName, tip);
  if (next.branchUpstreams[oldName]) {
    next.branchUpstreams[newName] = next.branchUpstreams[oldName] ?? "";
    delete next.branchUpstreams[oldName];
  }
  const wt = getActiveWorktree(next);
  if (wt.head.type === "branch" && wt.head.name === oldName)
    wt.head = { type: "branch", name: newName };
  return ok(
    next,
    [line(`Renamed branch '${oldName}' to '${newName}'.`, "success")],
    [
      { type: "branch-deleted", name: oldName },
      { type: "branch-created", name: newName, target: tip },
    ],
  );
}

function formatUpstreamBadge(state: RepoState, name: string, tip: string): string {
  const upRef = state.branchUpstreams[name];
  const upHash = upRef ? resolveRevision(state, upRef) : null;
  if (!upRef || !upHash) return "";
  const { ahead, behind } = getAheadBehind(state, tip, upHash);
  const parts = [
    ...(ahead > 0 ? [`ahead ${ahead}`] : []),
    ...(behind > 0 ? [`behind ${behind}`] : []),
  ];
  return parts.length > 0 ? `[${upRef}: ${parts.join(", ")}] ` : `[${upRef}] `;
}

function formatLocalBranchLine(
  state: RepoState,
  name: string,
  tip: string,
  headBranch: string | null,
  verbose: boolean,
  veryVerbose: boolean,
): TerminalLine {
  const prefix = name === headBranch ? "* " : "  ";
  const tone = name === headBranch ? "success" : "default";
  if (!verbose && !veryVerbose) return line(`${prefix}${name}`, tone);
  const subject = state.commits[tip]?.message.split("\n")[0] ?? "";
  const up = veryVerbose ? formatUpstreamBadge(state, name, tip) : "";
  return line(`${prefix}${name.padEnd(22)} ${tip} ${up}${subject}`, tone);
}

function matchesBranchFilters(
  state: RepoState,
  tip: string,
  headHash: string | null,
  merged: boolean,
  noMerged: boolean,
  containsHash: string | null,
): boolean {
  if (merged && headHash && !isAncestor(state, tip, headHash)) return false;
  if (noMerged && headHash && isAncestor(state, tip, headHash)) return false;
  if (containsHash && !isAncestor(state, containsHash, tip)) return false;
  return true;
}

function collectRemoteBranchLines(state: RepoState): TerminalLine[] {
  const out: TerminalLine[] = [];
  for (const r of Object.keys(state.remotes).sort()) {
    for (const b of Object.keys(state.remotes[r]?.tracking ?? {}).sort()) {
      out.push(line(`  remotes/${r}/${b}`, "muted"));
    }
  }
  return out;
}

function listBranches(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const showAll = getFlagBool(parsed, "all");
  const showRemotes = getFlagBool(parsed, "remotes");
  const verbose = getFlagBool(parsed, "verbose");
  const veryVerbose = getFlagBool(parsed, "very-verbose");
  const merged = getFlagBool(parsed, "merged");
  const noMerged = getFlagBool(parsed, "no-merged");
  const containsRev = getFlagString(parsed, "contains");
  const containsHash = containsRev ? resolveRevision(state, containsRev) : null;
  if (containsRev && !containsHash)
    return err(state, `error: malformed object name ${containsRev}`);

  const headBranch = getHeadBranchName(state);
  const headHash = getHeadCommitHash(state);
  const out: TerminalLine[] = [];
  if (!showRemotes) {
    for (const name of Object.keys(state.branches).sort()) {
      const tip = state.branches[name] ?? "";
      if (!matchesBranchFilters(state, tip, headHash, merged, noMerged, containsHash)) continue;
      out.push(formatLocalBranchLine(state, name, tip, headBranch, verbose, veryVerbose));
    }
  }
  if (showRemotes || showAll) out.push(...collectRemoteBranchLines(state));
  return ok(state, out);
}

function setBranchUpstream(
  state: RepoState,
  parsed: ParsedCommand,
  setUp: string,
): ExecutionResult {
  const branch = parsed.args[0] ?? getHeadBranchName(state);
  if (!branch || !state.branches[branch])
    return err(state, "fatal: cannot set upstream on detached HEAD or missing branch");
  if (!resolveRevision(state, setUp))
    return err(state, `fatal: the requested upstream branch '${setUp}' does not exist`);
  const next = cloneRepoState(state);
  next.branchUpstreams[branch] = setUp;
  return ok(next, [line(`branch '${branch}' set up to track '${setUp}'.`, "success")]);
}

function createBranchAt(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const [name = "", startPoint = "HEAD"] = parsed.args;
  if (!isValidBranchName(name)) return err(state, `fatal: '${name}' is not a valid branch name`);
  if (state.branches[name] && !getFlagBool(parsed, "force"))
    return err(state, `fatal: a branch named '${name}' already exists`);
  const targetHash = resolveRevision(state, startPoint);
  if (!targetHash) return err(state, `fatal: not a valid object name: '${startPoint}'`);
  const next = cloneRepoState(state);
  setBranchTip(next, name, targetHash);
  return ok(next, [], [{ type: "branch-created", name, target: targetHash }]);
}

export function runBranch(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const setUp = getFlagString(parsed, "set-upstream-to");
  if (setUp) return setBranchUpstream(state, parsed, setUp);
  if (getFlagBool(parsed, "unset-upstream")) {
    const branch = parsed.args[0] ?? getHeadBranchName(state);
    if (!branch) return err(state, "fatal: cannot unset upstream on detached HEAD");
    const next = cloneRepoState(state);
    delete next.branchUpstreams[branch];
    return ok(next);
  }
  if (getFlagBool(parsed, "delete") || getFlagBool(parsed, "force-delete")) {
    return deleteBranches(state, parsed.args, getFlagBool(parsed, "force-delete"));
  }
  if (getFlagBool(parsed, "move") || getFlagBool(parsed, "force-move")) {
    return renameBranch(state, parsed.args, getFlagBool(parsed, "force-move"));
  }
  const hasFilters =
    getFlagBool(parsed, "merged") ||
    getFlagBool(parsed, "no-merged") ||
    Boolean(getFlagString(parsed, "contains"));
  return parsed.args.length > 0 && !hasFilters
    ? createBranchAt(state, parsed)
    : listBranches(state, parsed);
}

function checkoutSinglePath(
  wt: WorktreeState,
  path: string,
  sourceTree: Record<string, string>,
  revHash: string | null,
  ours: boolean,
  theirs: boolean,
): void {
  const idxEntry = wt.index[path];
  if ((ours || theirs) && idxEntry?.mode === "conflict") {
    const picked = ours ? idxEntry.ours : idxEntry.theirs;
    if (picked !== null) wt.workingTree[path] = picked;
    return;
  }
  const val = sourceTree[path];
  if (val !== undefined) {
    wt.workingTree[path] = val;
    if (revHash) wt.index[path] = { mode: "normal", content: val };
  }
}

function checkoutPaths(
  state: RepoState,
  parsed: ParsedCommand,
  ours: boolean,
  theirs: boolean,
): ExecutionResult {
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const paths = parsed.pathspecs.length > 0 ? parsed.pathspecs : parsed.args;
  const revArg = parsed.pathspecs.length > 0 ? parsed.args[0] : undefined;
  const revHash = revArg ? resolveRevision(next, revArg) : null;
  if (revArg && !revHash)
    return err(state, `error: pathspec '${revArg}' did not match any known revision`);
  const sourceTree = revHash ? (next.commits[revHash]?.tree ?? {}) : getHeadTree(next);
  for (const rawTarget of paths) {
    const path = safePath(rawTarget);
    if (path) checkoutSinglePath(wt, path, sourceTree, revHash, ours, theirs);
  }
  let sourceLabel = "index";
  if (revArg) sourceLabel = revArg;
  else if (ours) sourceLabel = "ours";
  else if (theirs) sourceLabel = "theirs";
  return ok(next, [line(`Updated ${paths.length} path(s) from ${sourceLabel}`, "success")]);
}

function resolveSwitchDirtyTarget(
  state: RepoState,
  parsed: ParsedCommand,
  creating: boolean,
  orphan: boolean,
): string | null {
  if (orphan) return null;
  if (creating) return resolveRevision(state, parsed.args[0] ?? "HEAD");
  const raw = parsed.args[0];
  if (!raw) return null;
  if (raw === "-")
    return state.previousBranch ? (state.branches[state.previousBranch] ?? null) : null;
  return state.branches[raw] ?? resolveRevision(state, raw);
}

function createAndSwitchBranch(
  state: RepoState,
  name: string,
  startRef: string,
  forceCreate: boolean,
): ExecutionResult {
  if (!isValidBranchName(name)) return err(state, `fatal: '${name}' is not a valid branch name`);
  if (state.branches[name] && !forceCreate)
    return err(state, `fatal: a branch named '${name}' already exists`);
  const startHash = resolveRevision(state, startRef);
  if (!startHash) return err(state, `fatal: invalid reference: ${startRef}`);
  const next = cloneRepoState(state);
  const prevBranch = getHeadBranchName(next);
  const prevHash = getHeadCommitHash(next);
  setBranchTip(next, name, startHash);
  if (startRef.includes("/") && next.remotes[startRef.split("/")[0] ?? ""]) {
    next.branchUpstreams[name] = startRef;
  }
  if (prevBranch) next.previousBranch = prevBranch;
  getActiveWorktree(next).head = { type: "branch", name };
  if (startHash !== prevHash) applyWorktreeCheckout(next, next.commits[startHash]?.tree ?? {});
  recordReflog(
    next,
    startHash,
    "checkout",
    `moving from ${prevBranch ?? prevHash ?? "HEAD"} to ${name}`,
    name,
  );
  return ok(
    next,
    [line(`Switched to a new branch '${name}'`, "success")],
    [
      { type: "branch-created", name, target: startHash },
      { type: "head-moved", from: prevHash, to: startHash },
    ],
  );
}

function switchToBranch(state: RepoState, next: RepoState, name: string): ExecutionResult {
  const otherWt = Object.values(next.worktrees).find(
    (w) => w.id !== next.activeWorktreeId && w.head.type === "branch" && w.head.name === name,
  );
  if (otherWt) {
    return err(
      state,
      `fatal: '${name}' is already checked out at '${otherWt.path}'`,
      "A branch can only be checked out in one worktree at a time.",
    );
  }
  const prevBranch = getHeadBranchName(next);
  const prevHash = getHeadCommitHash(next);
  const targetHash = next.branches[name] ?? "";
  if (prevBranch && prevBranch !== name) next.previousBranch = prevBranch;
  getActiveWorktree(next).head = { type: "branch", name };
  applyWorktreeCheckout(next, next.commits[targetHash]?.tree ?? {});
  recordReflog(
    next,
    targetHash,
    "checkout",
    `moving from ${prevBranch ?? prevHash ?? "HEAD"} to ${name}`,
  );
  return ok(
    next,
    [line(`Switched to branch '${name}'`, "success")],
    [{ type: "head-moved", from: prevHash, to: targetHash }],
  );
}

function switchExistingOrDetach(
  state: RepoState,
  targetArg: string,
  isSwitch: boolean,
  detachFlag: boolean,
): ExecutionResult {
  const next = cloneRepoState(state);
  const resolvedName = targetArg === "-" ? (next.previousBranch ?? "") : targetArg;
  if (targetArg === "-" && !resolvedName) {
    return err(state, "fatal: invalid reference: - (no previous branch recorded)");
  }
  if (!detachFlag && next.branches[resolvedName]) return switchToBranch(state, next, resolvedName);
  const targetHash = resolveRevision(next, resolvedName);
  if (!targetHash) return err(state, `fatal: invalid reference: ${resolvedName}`);
  if (isSwitch && !detachFlag) {
    return err(
      state,
      `fatal: a branch is expected, got commit '${resolvedName}'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.`,
      "Pass -d (--detach) with 'git switch' to enter detached HEAD mode.",
    );
  }
  const prevBranch = getHeadBranchName(next);
  const prevHash = getHeadCommitHash(next);
  if (prevBranch) next.previousBranch = prevBranch;
  getActiveWorktree(next).head = { type: "detached", commit: targetHash };
  applyWorktreeCheckout(next, next.commits[targetHash]?.tree ?? {});
  recordReflog(
    next,
    targetHash,
    "checkout",
    `moving from ${prevBranch ?? prevHash ?? "HEAD"} to ${targetHash}`,
  );
  return ok(
    next,
    [
      line(`Note: switching to '${resolvedName}'.`, "warning"),
      line(
        `HEAD is now at ${targetHash} ${next.commits[targetHash]?.message.split("\n")[0] ?? ""}`,
        "warning",
      ),
    ],
    [{ type: "head-moved", from: prevHash, to: targetHash }],
  );
}

function createOrphanBranch(state: RepoState, orphanBranch: string): ExecutionResult {
  if (!isValidBranchName(orphanBranch))
    return err(state, `fatal: '${orphanBranch}' is not a valid branch name`);
  const next = cloneRepoState(state);
  const prevBranch = getHeadBranchName(next);
  const prevHash = getHeadCommitHash(next);
  if (prevBranch) next.previousBranch = prevBranch;
  getActiveWorktree(next).head = { type: "branch", name: orphanBranch };
  getActiveWorktree(next).index = createSafeRecord();
  return ok(
    next,
    [line(`Switched to a new orphan branch '${orphanBranch}'`, "success")],
    [{ type: "head-moved", from: prevHash, to: null }],
  );
}

function isBlockedByDirtySwitch(
  state: RepoState,
  parsed: ParsedCommand,
  creating: boolean,
  orphan: boolean,
): boolean {
  if (getFlagBool(parsed, "force")) return false;
  const target = resolveSwitchDirtyTarget(state, parsed, creating, orphan);
  return target !== null && target !== getHeadCommitHash(state) && isWorkingTreeDirty(state, false);
}

export function runSwitchOrCheckout(
  state: RepoState,
  parsed: ParsedCommand,
  isSwitch: boolean,
): ExecutionResult {
  const ours = getFlagBool(parsed, "ours");
  const theirs = getFlagBool(parsed, "theirs");
  if (!isSwitch && (ours || theirs || parsed.pathspecs.length > 0)) {
    return checkoutPaths(state, parsed, ours, theirs);
  }
  const createBranch = isSwitch ? getFlagString(parsed, "create") : getFlagString(parsed, "branch");
  const forceCreate = isSwitch
    ? getFlagString(parsed, "force-create")
    : getFlagString(parsed, "force-branch");
  const orphanBranch = getFlagString(parsed, "orphan");
  if (
    isBlockedByDirtySwitch(
      state,
      parsed,
      Boolean(createBranch || forceCreate),
      Boolean(orphanBranch),
    )
  ) {
    return err(
      state,
      "error: Your local changes to tracked files would be overwritten by checkout/switch.\nPlease commit your changes or stash them before you switch branches.",
      "Use 'git stash push -u' to shelve your work cleanly, or commit before switching.",
    );
  }
  if (orphanBranch) return createOrphanBranch(state, orphanBranch);
  const newName = createBranch ?? forceCreate;
  if (newName)
    return createAndSwitchBranch(state, newName, parsed.args[0] ?? "HEAD", Boolean(forceCreate));
  const targetArg = parsed.args[0];
  if (!targetArg)
    return err(state, `usage: git ${isSwitch ? "switch" : "checkout"} <branch-or-commit>`);
  return switchExistingOrDetach(
    state,
    targetArg,
    isSwitch,
    isSwitch && getFlagBool(parsed, "detach"),
  );
}

function abortMerge(state: RepoState): ExecutionResult {
  if (state.operation.type !== "merging")
    return err(state, "fatal: There is no merge to abort (MERGE_HEAD missing).");
  const next = cloneRepoState(state);
  const headHash = getHeadCommitHash(next);
  next.operation = { type: "idle" };
  next.mergeHead = null;
  if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
  return ok(next, [line("Merge aborted. Working tree restored to HEAD.", "warning")]);
}

function continueMerge(state: RepoState, customMsg?: string): ExecutionResult {
  if (state.operation.type !== "merging")
    return err(state, "fatal: There is no merge in progress (MERGE_HEAD missing).");
  if (hasConflicts(state))
    return err(state, `error: Resolve conflicts first: ${getConflictedPaths(state).join(", ")}`);
  const next = cloneRepoState(state);
  const op = next.operation;
  if (op.type !== "merging") return err(state, "fatal: merge state invalid");
  const headHash = getHeadCommitHash(next);
  let parents: string[];
  if (op.squash) parents = headHash ? [headHash] : [];
  else parents = headHash ? [headHash, op.theirsHash] : [op.theirsHash];
  const { summary, event } = commitIndex(next, customMsg ?? op.message, "commit (merge)", parents);
  next.operation = { type: "idle" };
  next.mergeHead = null;
  return ok(next, [summary], [event]);
}

function reportMergeConflict(
  next: RepoState,
  targetHash: string,
  targetRef: string,
  squash: boolean,
  noCommit: boolean,
  message: string,
  mergeOut: TreeMergeOutput,
): ExecutionResult {
  next.mergeHead = targetHash;
  next.operation = {
    type: "merging",
    theirsHash: targetHash,
    theirsLabel: targetRef,
    squash,
    noCommit,
    message,
  };
  const lines: TerminalLine[] = mergeOut.conflictedPaths.map((p) =>
    line(`CONFLICT (content): Merge conflict in ${p}`, "error"),
  );
  const events: GraphAnimationEvent[] = [
    { type: "conflict-triggered", paths: mergeOut.conflictedPaths },
  ];
  for (const p of mergeOut.rerereReplayed) {
    lines.push(line(`Resolved '${p}' using previous resolution.`, "accent"));
    events.push({ type: "rerere-replayed", path: p });
  }
  lines.push(
    line(
      "Automatic merge failed; fix conflicts and then commit the result (or run 'git merge --abort').",
      "warning",
    ),
  );
  const allReplayed = mergeOut.rerereReplayed.length === mergeOut.conflictedPaths.length;
  return err(
    next,
    "",
    allReplayed
      ? "rerere replayed your recorded fix into the working tree! Stage with 'git add' and finish with 'git commit'."
      : "Open the Conflict Resolver or run 'resolve <file> --ours|--theirs|--both', then 'git add <file>' and 'git commit'.",
    {
      lines,
      events,
      ...(allReplayed
        ? {}
        : { uiAction: { type: "open-conflict-resolver", paths: mergeOut.conflictedPaths } }),
    },
  );
}

function fastForwardMerge(
  next: RepoState,
  branch: string | null,
  headHash: string,
  targetHash: string,
  targetRef: string,
): ExecutionResult {
  next.origHead = headHash;
  advanceHead(next, targetHash);
  applyWorktreeCheckout(next, next.commits[targetHash]?.tree ?? {});
  recordReflog(next, targetHash, "merge", `Fast-forward ${targetRef}`, branch);
  const ev: GraphAnimationEvent = branch
    ? { type: "branch-moved", name: branch, from: headHash, to: targetHash }
    : { type: "head-moved", from: headHash, to: targetHash };
  return ok(
    next,
    [line(`Updating ${headHash}..${targetHash}`, "muted"), line("Fast-forward", "success")],
    [ev],
  );
}

function executeMergeStrategy(
  next: RepoState,
  baseTree: Record<string, string>,
  oursTree: Record<string, string>,
  theirsTree: Record<string, string>,
  targetRef: string,
  strategy: string | undefined,
  stratOpt: string | undefined,
): TreeMergeOutput {
  if (strategy === "ours") {
    applyWorktreeCheckout(next, oursTree);
    return { conflictedPaths: [], rerereReplayed: [], mergedTree: cloneStringRecord(oursTree) };
  }
  const validOpt = stratOpt === "ours" || stratOpt === "theirs" ? stratOpt : undefined;
  return applyThreeWayTreeMerge(next, baseTree, oursTree, theirsTree, "HEAD", targetRef, validOpt);
}

function finalizeThreeWayMerge(
  next: RepoState,
  parsed: ParsedCommand,
  headHash: string,
  targetHash: string,
  targetRef: string,
  mergeBase: string | null,
  customMsg: string | undefined,
): ExecutionResult {
  const branch = getHeadBranchName(next);
  const squash = getFlagBool(parsed, "squash");
  const noCommit = getFlagBool(parsed, "no-commit");
  const strategy = getFlagString(parsed, "strategy");
  const mergeOut = executeMergeStrategy(
    next,
    mergeBase ? (next.commits[mergeBase]?.tree ?? {}) : {},
    next.commits[headHash]?.tree ?? {},
    next.commits[targetHash]?.tree ?? {},
    targetRef,
    strategy,
    getFlagString(parsed, "strategy-option"),
  );
  const msg = customMsg ?? `Merge branch '${targetRef}' into ${branch ?? "HEAD"}`;
  next.origHead = headHash;
  if (mergeOut.conflictedPaths.length > 0) {
    return reportMergeConflict(next, targetHash, targetRef, squash, noCommit, msg, mergeOut);
  }
  if (squash || noCommit) {
    const text = squash
      ? "Squash commit -- not updating HEAD. Automatic merge went well; stopped before committing as requested."
      : "Automatic merge went well; stopped before committing as requested.";
    return ok(next, [line(text, "success")]);
  }
  const { summary, event } = commitIndex(next, msg, "merge", [headHash, targetHash]);
  return ok(
    next,
    [line(`Merge made by the '${strategy ?? "ort"}' strategy.`, "success"), summary],
    [event],
  );
}

export function runMerge(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (getFlagBool(parsed, "abort")) return abortMerge(state);
  const customMsg = getFlagString(parsed, "message");
  if (getFlagBool(parsed, "continue")) return continueMerge(state, customMsg);
  const targetRef = parsed.args[0];
  if (!targetRef)
    return err(
      state,
      "usage: git merge [--no-ff | --ff-only | --squash] [-X ours|theirs] <branch>",
    );

  const headHash = getHeadCommitHash(state);
  const targetHash = resolveRevision(state, targetRef);
  if (!headHash || !targetHash)
    return err(state, `merge: ${targetRef} - not something we can merge`);
  if (isAncestor(state, targetHash, headHash))
    return ok(state, [line("Already up to date.", "muted")]);

  const next = cloneRepoState(state);
  const mergeBase = findMergeBase(next, headHash, targetHash);
  if (!mergeBase && !getFlagBool(parsed, "allow-unrelated-histories")) {
    return err(
      state,
      "fatal: refusing to merge unrelated histories",
      "Pass --allow-unrelated-histories if you intentionally want to join two independent roots.",
    );
  }
  const canFf = isAncestor(next, headHash, targetHash);
  const allowFf =
    canFf &&
    !getFlagBool(parsed, "no-ff") &&
    !getFlagBool(parsed, "squash") &&
    !getFlagBool(parsed, "no-commit");
  if (allowFf)
    return fastForwardMerge(next, getHeadBranchName(next), headHash, targetHash, targetRef);
  if (getFlagBool(parsed, "ff-only") && !canFf) {
    return err(
      state,
      "fatal: Not possible to fast-forward, aborting.",
      "Branches have diverged. Remove --ff-only to create a merge commit, or use 'git rebase' for linear history.",
    );
  }
  return finalizeThreeWayMerge(next, parsed, headHash, targetHash, targetRef, mergeBase, customMsg);
}

function listTags(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const pointsAt = getFlagString(parsed, "points-at");
  const containsRev = getFlagString(parsed, "contains");
  const pointsAtHash = pointsAt ? resolveRevision(state, pointsAt) : null;
  const containsHash = containsRev ? resolveRevision(state, containsRev) : null;
  const pattern = (getFlagString(parsed, "list") ?? parsed.args[0])?.replaceAll("*", "");
  const showLines = getFlagBool(parsed, "lines");
  const out = Object.keys(state.tags)
    .sort()
    .flatMap((name) => {
      const tag = state.tags[name];
      if (!tag) return [];
      if (pattern && !name.includes(pattern)) return [];
      if (pointsAtHash && tag.target !== pointsAtHash) return [];
      if (containsHash && !isAncestor(state, containsHash, tag.target)) return [];
      return [
        line(showLines && tag.message ? `${name.padEnd(18)} ${tag.message}` : name, "accent"),
      ];
    });
  return ok(state, out);
}

function deleteTag(state: RepoState, name: string | undefined): ExecutionResult {
  if (!name || !state.tags[name]) return err(state, `error: tag '${name ?? ""}' not found.`);
  const next = cloneRepoState(state);
  const oldTarget = next.tags[name]?.target ?? "";
  delete next.tags[name];
  return ok(next, [line(`Deleted tag '${name}' (was ${oldTarget})`, "muted")]);
}

function isTagListRequest(parsed: ParsedCommand): boolean {
  return (
    parsed.args.length === 0 ||
    getFlagBool(parsed, "list") ||
    Boolean(getFlagString(parsed, "points-at")) ||
    Boolean(getFlagString(parsed, "contains"))
  );
}

export function runTag(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (getFlagBool(parsed, "delete")) return deleteTag(state, parsed.args[0]);
  if (isTagListRequest(parsed)) return listTags(state, parsed);
  const tagName = parsed.args[0] ?? "";
  if (!isValidBranchName(tagName))
    return err(state, `fatal: '${tagName}' is not a valid tag name.`);
  if (state.tags[tagName] && !getFlagBool(parsed, "force"))
    return err(state, `fatal: tag '${tagName}' already exists`);
  const targetRef = parsed.args[1] ?? "HEAD";
  const targetHash = resolveRevision(state, targetRef);
  if (!targetHash) return err(state, `fatal: Failed to resolve '${targetRef}' as a valid ref.`);
  const next = cloneRepoState(state);
  const message = getFlagString(parsed, "message");
  const isAnnotated = getFlagBool(parsed, "annotate") || message !== undefined;
  next.tags[tagName] = {
    name: tagName,
    target: targetHash,
    annotated: isAnnotated,
    ...(message !== undefined ? { message } : {}),
    ...(isAnnotated ? { tagger: next.config["user.name"] ?? "Intern #4091" } : {}),
  };
  return ok(next, [
    line(`Created ${isAnnotated ? "annotated " : ""}tag '${tagName}' at ${targetHash}`, "success"),
  ]);
}

function expandCommitArgs(state: RepoState, args: string[]): string[] | null {
  const hashes: string[] = [];
  for (const arg of args) {
    if (arg.includes("..")) {
      const [leftExpr, rightExpr] = arg.split("..");
      const left = resolveRevision(state, leftExpr || "HEAD");
      const right = resolveRevision(state, rightExpr || "HEAD");
      if (!left || !right) return null;
      hashes.push(...getFirstParentChain(state, left, right));
      continue;
    }
    const h = resolveRevision(state, arg);
    if (!h) return null;
    hashes.push(h);
  }
  return hashes;
}

type SequencerMode = "cherry-pick" | "revert";

interface SequencerOpts {
  noCommit: boolean;
  recordOrigin: boolean;
  mainlineParent?: number;
  strategyOption?: "ours" | "theirs";
}

function buildSequencerMessage(
  mode: SequencerMode,
  commit: CommitNode,
  recordOrigin: boolean,
): string {
  if (mode === "revert") {
    const subj = commit.message.split("\n")[0] ?? commit.hash;
    return `Revert "${subj}"\n\nThis reverts commit ${commit.hash}.`;
  }
  return recordOrigin
    ? `${commit.message}\n(cherry picked from commit ${commit.hash})`
    : commit.message;
}

function pauseSequencerConflict(
  mode: SequencerMode,
  state: RepoState,
  targetHash: string,
  remaining: string[],
  opts: SequencerOpts,
  conflictedPaths: string[],
): ExecutionResult {
  if (mode === "cherry-pick") {
    state.cherryPickHead = targetHash;
    state.operation = {
      type: "cherry-picking",
      queue: remaining,
      currentHash: targetHash,
      noCommit: opts.noCommit,
      recordOrigin: opts.recordOrigin,
      ...(opts.mainlineParent ? { mainlineParent: opts.mainlineParent } : {}),
      ...(opts.strategyOption ? { strategyOption: opts.strategyOption } : {}),
    };
  } else {
    state.operation = {
      type: "reverting",
      queue: remaining,
      currentHash: targetHash,
      noCommit: opts.noCommit,
      ...(opts.mainlineParent ? { mainlineParent: opts.mainlineParent } : {}),
    };
  }
  const lines = [
    ...conflictedPaths.map((p) => line(`CONFLICT (content): Merge conflict in ${p}`, "error")),
    line(`Resolve conflicts, stage with 'git add', then run 'git ${mode} --continue'.`, "warning"),
  ];
  return err(state, "", undefined, {
    lines,
    events: [{ type: "conflict-triggered", paths: conflictedPaths }],
    uiAction: { type: "open-conflict-resolver", paths: conflictedPaths },
  });
}

function mergeSequencerCommit(
  mode: SequencerMode,
  state: RepoState,
  commit: CommitNode,
  opts: SequencerOpts,
): TreeMergeOutput {
  const parentHash = commit.parents[(opts.mainlineParent ?? 1) - 1];
  const parentTree = parentHash ? (state.commits[parentHash]?.tree ?? {}) : {};
  const oursTree = treeFromIndex(getActiveWorktree(state).index);
  if (mode === "revert") {
    return applyThreeWayTreeMerge(
      state,
      commit.tree,
      oursTree,
      parentTree,
      "HEAD",
      `parent of ${commit.hash}`,
    );
  }
  return applyThreeWayTreeMerge(
    state,
    parentTree,
    oursTree,
    commit.tree,
    "HEAD",
    `${commit.hash} (${commit.message.split("\n")[0] ?? ""})`,
    opts.strategyOption,
  );
}

function applySingleSequencerCommit(
  mode: SequencerMode,
  state: RepoState,
  targetHash: string,
  remaining: string[],
  opts: SequencerOpts,
): { stop?: ExecutionResult; lines: TerminalLine[]; events: GraphAnimationEvent[] } {
  const commit = state.commits[targetHash];
  if (!commit)
    return { stop: err(state, `fatal: bad commit ${targetHash}`), lines: [], events: [] };
  if (commit.parents.length > 1 && !opts.mainlineParent) {
    const tip =
      mode === "revert"
        ? "Reverting a merge commit requires '-m 1' so Git knows which parent is the mainline trunk."
        : "Specify -m 1 to cherry-pick changes relative to the merge commit's first parent.";
    return {
      stop: err(state, `error: commit ${targetHash} is a merge but no -m option was given.`, tip),
      lines: [],
      events: [],
    };
  }
  const merged = mergeSequencerCommit(mode, state, commit, opts);
  if (merged.conflictedPaths.length > 0) {
    return {
      stop: pauseSequencerConflict(
        mode,
        state,
        targetHash,
        remaining,
        opts,
        merged.conflictedPaths,
      ),
      lines: [],
      events: [],
    };
  }
  if (opts.noCommit) {
    const label =
      mode === "revert" ? `Applied inverse of ${targetHash}` : `Applied changes from ${targetHash}`;
    return {
      lines: [line(`${label} to working tree and index (--no-commit).`, "success")],
      events: [],
    };
  }
  const headHash = getHeadCommitHash(state);
  const { summary, event } = commitIndex(
    state,
    buildSequencerMessage(mode, commit, opts.recordOrigin),
    mode,
    headHash ? [headHash] : [],
    mode === "revert" ? "pass" : (commit.testStatus ?? "pass"),
  );
  return { lines: [summary], events: [event] };
}

function executeSequencerQueue(
  mode: SequencerMode,
  state: RepoState,
  queue: string[],
  opts: SequencerOpts,
): ExecutionResult {
  const remaining = [...queue];
  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];
  while (remaining.length > 0) {
    const hash = remaining.shift();
    if (!hash) break;
    const step = applySingleSequencerCommit(mode, state, hash, remaining, opts);
    if (step.stop) {
      return {
        ...step.stop,
        lines: [...out, ...step.stop.lines],
        events: [...events, ...step.stop.events],
      };
    }
    out.push(...step.lines);
    events.push(...step.events);
  }
  state.operation = { type: "idle" };
  if (mode === "cherry-pick") state.cherryPickHead = null;
  return ok(state, out, events);
}

function abortSequencer(mode: SequencerMode, state: RepoState): ExecutionResult {
  const opType = mode === "cherry-pick" ? "cherry-picking" : "reverting";
  if (state.operation.type !== opType) return err(state, `error: no ${mode} in progress`);
  const next = cloneRepoState(state);
  const headHash = getHeadCommitHash(next);
  next.operation = { type: "idle" };
  if (mode === "cherry-pick") next.cherryPickHead = null;
  if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
  return ok(next, [
    line(`${mode === "cherry-pick" ? "Cherry-pick" : "Revert"} aborted.`, "warning"),
  ]);
}

function finishPausedSequencerStep(
  mode: SequencerMode,
  state: RepoState,
  next: RepoState,
  currentHash: string,
  noCommit: boolean,
  recordOrigin: boolean,
  isCont: boolean,
): { error?: ExecutionResult; lines: TerminalLine[]; events: GraphAnimationEvent[] } {
  if (!isCont) {
    const headHash = getHeadCommitHash(next);
    if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
    return { lines: [], events: [] };
  }
  if (noCommit) return { lines: [], events: [] };
  const target = next.commits[currentHash];
  if (!target) return { error: err(state, `fatal: missing ${mode} commit`), lines: [], events: [] };
  const headHash = getHeadCommitHash(next);
  const res = commitIndex(
    next,
    buildSequencerMessage(mode, target, recordOrigin),
    mode,
    headHash ? [headHash] : [],
    mode === "revert" ? "pass" : (target.testStatus ?? "pass"),
  );
  return { lines: [res.summary], events: [res.event] };
}

function resumeSequencer(mode: SequencerMode, state: RepoState, isCont: boolean): ExecutionResult {
  const opType = mode === "cherry-pick" ? "cherry-picking" : "reverting";
  if (state.operation.type !== opType) return err(state, `error: no ${mode} in progress`);
  if (isCont && hasConflicts(state))
    return err(state, `error: Resolve conflicts first: ${getConflictedPaths(state).join(", ")}`);
  const next = cloneRepoState(state);
  const op = next.operation;
  if (op.type !== "cherry-picking" && op.type !== "reverting")
    return err(state, `error: invalid ${mode} state`);
  const opts: SequencerOpts = {
    noCommit: op.noCommit,
    recordOrigin: op.type === "cherry-picking" ? op.recordOrigin : false,
    ...(op.mainlineParent ? { mainlineParent: op.mainlineParent } : {}),
    ...(op.type === "cherry-picking" && op.strategyOption
      ? { strategyOption: op.strategyOption }
      : {}),
  };
  const step = finishPausedSequencerStep(
    mode,
    state,
    next,
    op.currentHash,
    op.noCommit,
    opts.recordOrigin,
    isCont,
  );
  if (step.error) return step.error;
  const rest = executeSequencerQueue(mode, next, op.queue, opts);
  return {
    ...rest,
    lines: [...step.lines, ...rest.lines],
    events: [...step.events, ...rest.events],
  };
}

function parseSequencerOpts(mode: SequencerMode, parsed: ParsedCommand): SequencerOpts {
  const mainlineRaw = getFlagString(parsed, "mainline");
  const mainlineParent = mainlineRaw ? Number.parseInt(mainlineRaw, 10) : undefined;
  const stratOpt = getFlagString(parsed, "strategy-option");
  const validOpt = stratOpt === "ours" || stratOpt === "theirs" ? stratOpt : undefined;
  return {
    noCommit: getFlagBool(parsed, "no-commit"),
    recordOrigin: mode === "cherry-pick" && getFlagBool(parsed, "record-origin"),
    ...(mainlineParent && !Number.isNaN(mainlineParent) ? { mainlineParent } : {}),
    ...(validOpt ? { strategyOption: validOpt } : {}),
  };
}

function runSequencer(
  mode: SequencerMode,
  state: RepoState,
  parsed: ParsedCommand,
): ExecutionResult {
  if (getFlagBool(parsed, "abort")) return abortSequencer(mode, state);
  if (getFlagBool(parsed, "skip") || getFlagBool(parsed, "continue")) {
    return resumeSequencer(mode, state, getFlagBool(parsed, "continue"));
  }
  if (parsed.args.length === 0) {
    return err(
      state,
      `usage: git ${mode} [-n]${mode === "cherry-pick" ? " [-x]" : ""} [-m <parent>] <commit>...`,
    );
  }
  const commits = expandCommitArgs(state, parsed.args);
  if (!commits || commits.length === 0)
    return err(state, `fatal: bad revision '${parsed.args[0]}'`);
  return executeSequencerQueue(
    mode,
    cloneRepoState(state),
    mode === "revert" ? commits.reverse() : commits,
    parseSequencerOpts(mode, parsed),
  );
}

export function runCherryPick(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  return runSequencer("cherry-pick", state, parsed);
}

export function runRevert(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  return runSequencer("revert", state, parsed);
}
