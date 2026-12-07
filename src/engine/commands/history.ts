import { createSafeRecord } from "../../security/safe-keys";
import { getFlagBool, getFlagString, type ParsedCommand } from "../parser";
import {
  buildIndexFromTree,
  cloneRepoState,
  cloneStringRecord,
  createCommitObject,
  findMergeBase,
  getActiveWorktree,
  getConflictedPaths,
  getFirstParentChain,
  getHeadBranchName,
  getHeadCommitHash,
  getHeadTree,
  hasConflicts,
  isAncestor,
  isWorkingTreeDirty,
  matchesPathspec,
  recordReflog,
  resolveRevision,
  setBranchTip,
  treeFromIndex,
} from "../repo-helpers";
import type {
  CommitNode,
  ExecutionResult,
  GraphAnimationEvent,
  RebaseRuntimeState,
  RebaseTodoItem,
  RepoState,
  TerminalLine,
} from "../types";
import { applyThreeWayTreeMerge, applyWorktreeCheckout } from "./branching";
import { err, line, ok } from "./shared";
import { runStash } from "./staging";

function runAutoStash(state: RepoState, action: "push" | "pop"): RepoState {
  return runStash(state, {
    raw: `git stash ${action}`,
    program: "git",
    subcommand: "stash",
    flags: {},
    args: [action],
    pathspecs: [],
    tokens: ["git", "stash", action],
  }).nextState;
}

type ResetMode = "soft" | "mixed" | "hard" | "keep" | "merge";

function resolveResetMode(parsed: ParsedCommand): ResetMode {
  if (getFlagBool(parsed, "soft")) return "soft";
  if (getFlagBool(parsed, "hard")) return "hard";
  if (getFlagBool(parsed, "keep")) return "keep";
  if (getFlagBool(parsed, "merge")) return "merge";
  return "mixed";
}

function resetPaths(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const revRef = parsed.args[0] ?? "HEAD";
  const next = cloneRepoState(state);
  const revHash = resolveRevision(next, revRef);
  if (!revHash) return err(state, `fatal: ambiguous argument '${revRef}': unknown revision`);
  const wt = getActiveWorktree(next);
  const revTree = next.commits[revHash]?.tree ?? {};
  for (const path of new Set([...Object.keys(wt.index), ...Object.keys(revTree)])) {
    if (!matchesPathspec(path, parsed.pathspecs)) continue;
    const val = revTree[path];
    if (val === undefined) delete wt.index[path];
    else wt.index[path] = { mode: "normal", content: val };
  }
  return ok(next, [line(`Unstaged changes after reset from ${revRef}.`, "success")]);
}

function applyResetWorktree(
  next: RepoState,
  mode: ResetMode,
  prevTree: Record<string, string>,
  targetTree: Record<string, string>,
): void {
  const wt = getActiveWorktree(next);
  if (mode === "soft") return;
  if (mode === "mixed") {
    wt.index = buildIndexFromTree(targetTree);
    return;
  }
  const untracked = createSafeRecord<string>();
  for (const [p, v] of Object.entries(wt.workingTree)) {
    if (prevTree[p] === undefined && wt.index[p] === undefined) untracked[p] = v;
  }
  wt.workingTree = { ...cloneStringRecord(targetTree), ...untracked };
  wt.index = buildIndexFromTree(targetTree);
  next.operation = { type: "idle" };
  next.mergeHead = null;
  next.cherryPickHead = null;
  next.rebaseHead = null;
}

export function runReset(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (parsed.pathspecs.length > 0) return resetPaths(state, parsed);
  const mode = resolveResetMode(parsed);
  const targetRef = parsed.args[0] ?? "HEAD";
  const next = cloneRepoState(state);
  const targetHash = resolveRevision(next, targetRef);
  const target = targetHash ? next.commits[targetHash] : undefined;
  if (!targetHash || !target)
    return err(state, `fatal: ambiguous argument '${targetRef}': unknown revision`);

  const wt = getActiveWorktree(next);
  const prevHash = getHeadCommitHash(next);
  const branch = getHeadBranchName(next);
  const prevTree = getHeadTree(next);

  if (mode === "keep") {
    const blocked = Object.keys(wt.workingTree).find(
      (p) => prevTree[p] !== target.tree[p] && wt.workingTree[p] !== prevTree[p],
    );
    if (blocked) {
      return err(
        state,
        `error: Entry '${blocked}' not uptodate. Cannot merge.\nfatal: Could not reset index file to revision '${targetRef}'.`,
      );
    }
  }

  next.origHead = prevHash;
  if (branch) setBranchTip(next, branch, targetHash);
  else wt.head = { type: "detached", commit: targetHash };
  applyResetWorktree(next, mode, prevTree, target.tree);

  recordReflog(next, targetHash, "reset", `moving to ${targetRef}`, branch);
  const ev: GraphAnimationEvent =
    branch && prevHash
      ? { type: "branch-moved", name: branch, from: prevHash, to: targetHash }
      : { type: "head-moved", from: prevHash, to: targetHash };
  const subject = target.message.split("\n")[0] ?? "";
  const msg =
    mode === "hard"
      ? `HEAD is now at ${targetHash} ${subject}`
      : `Moved ${branch ?? "HEAD"} to ${targetHash} (--${mode})`;
  return ok(next, [line(msg, "success")], [ev]);
}

function insertAutosquashItem(result: RebaseTodoItem[], fixItem: RebaseTodoItem): void {
  const subj = fixItem.message.split("\n")[0] ?? "";
  const isFixup = subj.startsWith("fixup! ");
  const prefix = subj.slice(isFixup ? 7 : 8).trim();
  const targetIdx = result.findIndex((r) => (r.message.split("\n")[0] ?? "").startsWith(prefix));
  const transformed: RebaseTodoItem = { ...fixItem, action: isFixup ? "fixup" : "squash" };
  if (targetIdx === -1) {
    result.push(transformed);
    return;
  }
  let pos = targetIdx + 1;
  while (
    pos < result.length &&
    (result[pos]?.action === "fixup" || result[pos]?.action === "squash")
  ) {
    pos++;
  }
  result.splice(pos, 0, transformed);
}

export function buildAutosquashOrder(items: RebaseTodoItem[]): RebaseTodoItem[] {
  const result: RebaseTodoItem[] = [];
  const deferred: RebaseTodoItem[] = [];
  for (const item of items) {
    const subj = item.message.split("\n")[0] ?? "";
    if (subj.startsWith("fixup! ") || subj.startsWith("squash! ")) deferred.push(item);
    else result.push({ ...item });
  }
  for (const fixItem of deferred) insertAutosquashItem(result, fixItem);
  return result;
}

function abortRebase(state: RepoState): ExecutionResult {
  const op = state.operation;
  if (op.type !== "rebasing" && op.type !== "interactive-rebase-plan")
    return err(state, "fatal: No rebase in progress?");
  const next = cloneRepoState(state);
  const origBranch = op.type === "rebasing" ? op.runtime.originalBranch : op.originalBranch;
  const origCommit = op.type === "rebasing" ? op.runtime.originalHeadCommit : op.originalHeadCommit;
  const hadAutostash = op.type === "rebasing" ? op.runtime.autostashApplied : op.autostashApplied;
  if (origBranch) {
    setBranchTip(next, origBranch, origCommit);
    getActiveWorktree(next).head = { type: "branch", name: origBranch };
  } else {
    getActiveWorktree(next).head = { type: "detached", commit: origCommit };
  }
  applyWorktreeCheckout(next, next.commits[origCommit]?.tree ?? {});
  next.operation = { type: "idle" };
  next.rebaseHead = null;
  const finalState = hadAutostash && next.stash.length > 0 ? runAutoStash(next, "pop") : next;
  return ok(finalState, [line("Rebase aborted. Original branch tip restored.", "warning")]);
}

function commitPendingRebaseItem(
  next: RepoState,
  item: RebaseTodoItem,
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): void {
  const wt = getActiveWorktree(next);
  const headHash = getHeadCommitHash(next);
  const orig = next.commits[item.hash];
  const committed = createCommitObject(next, {
    parents: headHash ? [headHash] : [],
    tree: treeFromIndex(wt.index),
    message: item.message,
    ...(orig
      ? { author: orig.author, email: orig.email, testStatus: orig.testStatus ?? "pass" }
      : {}),
  });
  wt.head = { type: "detached", commit: committed.hash };
  events.push({
    type: "commit-created",
    hash: committed.hash,
    parents: committed.parents,
    branch: null,
  });
  out.push(
    line(`[detached HEAD ${committed.hash}] ${committed.message.split("\n")[0] ?? ""}`, "success"),
  );
}

function continueOrSkipRebase(
  state: RepoState,
  skip: boolean,
  validOpt?: "ours" | "theirs",
): ExecutionResult {
  if (state.operation.type !== "rebasing") return err(state, "fatal: No rebase in progress?");
  if (!skip && hasConflicts(state))
    return err(state, `error: Resolve conflicts first: ${getConflictedPaths(state).join(", ")}`);
  const next = cloneRepoState(state);
  if (next.operation.type !== "rebasing") return err(state, "fatal: invalid rebase state");
  const runtime = next.operation.runtime;
  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];

  if (skip) {
    const headHash = getHeadCommitHash(next);
    if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
  } else if (runtime.currentItem && !runtime.waitingForEdit) {
    commitPendingRebaseItem(next, runtime.currentItem, out, events);
  }
  runtime.currentItem = null;
  runtime.waitingForEdit = false;
  const res = continueRebaseRuntime(next, runtime, validOpt);
  return { ...res, lines: [...out, ...res.lines], events: [...events, ...res.events] };
}

function resolveRebaseTargets(
  state: RepoState,
  parsed: ParsedCommand,
  originalBranch: string | null,
  rootFlag: boolean,
): { upstreamHash: string | null; ontoHash: string | null } | { error: string } {
  const upstreamArg = parsed.args[0];
  let upstreamHash: string | null = null;
  if (!rootFlag) {
    if (upstreamArg) {
      upstreamHash = resolveRevision(state, upstreamArg);
      if (!upstreamHash) return { error: `fatal: invalid upstream '${upstreamArg}'` };
    } else if (originalBranch && state.branchUpstreams[originalBranch]) {
      upstreamHash = resolveRevision(state, state.branchUpstreams[originalBranch] ?? "");
    } else {
      return { error: "usage: git rebase [-i] [--onto <newbase>] <upstream> [<branch>]" };
    }
  }
  const ontoRef = getFlagString(parsed, "onto");
  const ontoHash = ontoRef ? resolveRevision(state, ontoRef) : upstreamHash;
  if (!ontoHash && !rootFlag)
    return { error: `fatal: invalid target base '${ontoRef ?? upstreamArg ?? ""}'` };
  return { upstreamHash, ontoHash };
}

function prepareRebaseWorkspace(
  state: RepoState,
  parsed: ParsedCommand,
): { working: RepoState; autostashApplied: boolean } | ExecutionResult {
  let working = cloneRepoState(state);
  let autostashApplied = false;
  if (isWorkingTreeDirty(working, false)) {
    const allowStash =
      getFlagBool(parsed, "autostash") || state.config["rebase.autostash"] === "true";
    if (!allowStash) {
      return err(
        state,
        "error: cannot rebase: You have unstaged or uncommitted changes.\nPlease commit or stash them.",
        "Pass --autostash to automatically stash and restore local changes around the rebase.",
      );
    }
    working = runAutoStash(working, "push");
    autostashApplied = true;
  }
  const branchArg = parsed.args[1];
  if (branchArg) {
    const tip = working.branches[branchArg];
    if (!tip) return err(state, `fatal: invalid branch '${branchArg}'`);
    getActiveWorktree(working).head = { type: "branch", name: branchArg };
    applyWorktreeCheckout(working, working.commits[tip]?.tree ?? {});
  }
  return { working, autostashApplied };
}

function fastForwardOrUpToDate(
  working: RepoState,
  originalBranch: string | null,
  originalHead: string,
  ontoHash: string | null,
): ExecutionResult {
  if (ontoHash && isAncestor(working, originalHead, ontoHash)) {
    if (originalBranch) setBranchTip(working, originalBranch, ontoHash);
    else getActiveWorktree(working).head = { type: "detached", commit: ontoHash };
    applyWorktreeCheckout(working, working.commits[ontoHash]?.tree ?? {});
    return ok(working, [
      line(`Fast-forwarded ${originalBranch ?? "HEAD"} to ${ontoHash}.`, "success"),
    ]);
  }
  return ok(working, [line(`Current branch ${originalBranch ?? "HEAD"} is up to date.`, "muted")]);
}

function openInteractiveRebase(
  working: RepoState,
  baseTarget: string,
  originalBranch: string | null,
  originalHead: string,
  todoItems: RebaseTodoItem[],
  autosquash: boolean,
  execCmd: string | undefined,
  autostashApplied: boolean,
): ExecutionResult {
  working.operation = {
    type: "interactive-rebase-plan",
    base: baseTarget,
    onto: baseTarget,
    originalBranch,
    originalHeadCommit: originalHead,
    items: todoItems,
    autosquash,
    ...(execCmd ? { execCommand: execCmd } : {}),
    autostashApplied,
  };
  return ok(
    working,
    [
      line(
        `Opened interactive rebase plan for ${todoItems.length} commit(s)${autosquash ? " (--autosquash applied)" : ""}.`,
        "accent",
      ),
    ],
    [],
    { uiAction: { type: "open-rebase-editor", base: baseTarget, items: todoItems, autosquash } },
  );
}

function startOrOpenRebase(
  working: RepoState,
  parsed: ParsedCommand,
  originalBranch: string | null,
  originalHead: string,
  ontoHash: string | null,
  commits: string[],
  autostashApplied: boolean,
  validOpt: "ours" | "theirs" | undefined,
): ExecutionResult {
  const autosquash =
    getFlagBool(parsed, "autosquash") || working.config["rebase.autosquash"] === "true";
  const rawItems: RebaseTodoItem[] = commits.map((hash) => ({
    action: "pick",
    hash,
    message: working.commits[hash]?.message ?? "",
  }));
  const todoItems = autosquash ? buildAutosquashOrder(rawItems) : rawItems;
  const execCmd = getFlagString(parsed, "exec");

  if (getFlagBool(parsed, "interactive")) {
    const baseTarget =
      ontoHash ?? (commits[0] ? (working.commits[commits[0]]?.parents[0] ?? "") : "");
    return openInteractiveRebase(
      working,
      baseTarget,
      originalBranch,
      originalHead,
      todoItems,
      autosquash,
      execCmd,
      autostashApplied,
    );
  }
  const runtime: RebaseRuntimeState = {
    onto: ontoHash ?? "",
    originalBranch,
    originalHeadCommit: originalHead,
    remaining: todoItems,
    currentItem: null,
    ...(execCmd ? { execCommand: execCmd } : {}),
    autostashApplied,
  };
  working.origHead = originalHead;
  if (runtime.onto) {
    getActiveWorktree(working).head = { type: "detached", commit: runtime.onto };
    applyWorktreeCheckout(working, working.commits[runtime.onto]?.tree ?? {});
  }
  return continueRebaseRuntime(working, runtime, validOpt);
}

export function runRebase(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const stratOpt = getFlagString(parsed, "strategy-option");
  const validOpt = stratOpt === "ours" || stratOpt === "theirs" ? stratOpt : undefined;
  if (getFlagBool(parsed, "abort")) return abortRebase(state);
  if (getFlagBool(parsed, "skip")) return continueOrSkipRebase(state, true, validOpt);
  if (getFlagBool(parsed, "continue")) return continueOrSkipRebase(state, false, validOpt);

  const prep = prepareRebaseWorkspace(state, parsed);
  if ("exitCode" in prep) return prep;
  const { working, autostashApplied } = prep;

  const originalBranch = getHeadBranchName(working);
  const originalHead = getHeadCommitHash(working);
  if (!originalHead) return err(state, "fatal: cannot rebase an unborn branch");

  const targets = resolveRebaseTargets(
    working,
    parsed,
    originalBranch,
    getFlagBool(parsed, "root"),
  );
  if ("error" in targets) return err(state, targets.error);
  const { upstreamHash, ontoHash } = targets;
  const ontoRef = getFlagString(parsed, "onto");
  let effectiveBase: string | null = null;
  if (upstreamHash) {
    effectiveBase = ontoRef ? upstreamHash : findMergeBase(working, upstreamHash, originalHead);
  }
  const commits = getFirstParentChain(working, effectiveBase, originalHead);
  if (commits.length === 0 && !getFlagBool(parsed, "interactive")) {
    return fastForwardOrUpToDate(working, originalBranch, originalHead, ontoHash);
  }
  return startOrOpenRebase(
    working,
    parsed,
    originalBranch,
    originalHead,
    ontoHash,
    commits,
    autostashApplied,
    validOpt,
  );
}

export function applyInteractiveRebasePlan(
  state: RepoState,
  items: RebaseTodoItem[],
): ExecutionResult {
  if (state.operation.type !== "interactive-rebase-plan")
    return err(state, "fatal: no interactive rebase plan is active");
  const next = cloneRepoState(state);
  const op = next.operation;
  if (op.type !== "interactive-rebase-plan")
    return err(state, "fatal: invalid interactive rebase state");
  const runtime: RebaseRuntimeState = {
    onto: op.onto,
    originalBranch: op.originalBranch,
    originalHeadCommit: op.originalHeadCommit,
    remaining: items.map((i) => ({ ...i })),
    currentItem: null,
    ...(op.execCommand ? { execCommand: op.execCommand } : {}),
    ...(op.autostashApplied ? { autostashApplied: op.autostashApplied } : {}),
  };
  next.origHead = op.originalHeadCommit;
  const wt = getActiveWorktree(next);
  if (runtime.onto && next.commits[runtime.onto]) {
    wt.head = { type: "detached", commit: runtime.onto };
    applyWorktreeCheckout(next, next.commits[runtime.onto]?.tree ?? {});
  } else {
    wt.workingTree = createSafeRecord<string>();
    wt.index = createSafeRecord();
  }
  return continueRebaseRuntime(next, runtime);
}

function pauseRebaseConflict(
  state: RepoState,
  runtime: RebaseRuntimeState,
  item: RebaseTodoItem,
  conflictedPaths: string[],
  rerereReplayed: string[],
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): ExecutionResult {
  runtime.currentItem = item;
  state.rebaseHead = item.hash;
  state.operation = { type: "rebasing", runtime };
  for (const p of conflictedPaths)
    out.push(line(`CONFLICT (content): Merge conflict in ${p}`, "error"));
  for (const p of rerereReplayed) {
    out.push(line(`Resolved '${p}' using previous resolution.`, "accent"));
    events.push({ type: "rerere-replayed", path: p });
  }
  out.push(
    line(
      "Resolve all conflicts, stage with 'git add', then run 'git rebase --continue'.",
      "warning",
    ),
  );
  events.push({ type: "conflict-triggered", paths: conflictedPaths });
  const needsUi = rerereReplayed.length < conflictedPaths.length;
  return err(state, "", undefined, {
    lines: out,
    events,
    ...(needsUi ? { uiAction: { type: "open-conflict-resolver", paths: conflictedPaths } } : {}),
  });
}

function checkRebasePostHooks(
  state: RepoState,
  runtime: RebaseRuntimeState,
  item: RebaseTodoItem,
  replayed: CommitNode,
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): ExecutionResult | undefined {
  if (runtime.execCommand === "test" || runtime.execCommand === "npm test") {
    if (replayed.testStatus === "fail") {
      runtime.currentItem = item;
      runtime.waitingForEdit = true;
      state.operation = { type: "rebasing", runtime };
      out.push(
        line(`Executing: ${runtime.execCommand}`, "muted"),
        line(`FAIL at ${replayed.hash} (${replayed.message.split("\n")[0] ?? ""})`, "error"),
        line("Stopped for --exec failure. Fix and run 'git rebase --continue'.", "warning"),
      );
      return err(state, "", undefined, { lines: out, events });
    }
    out.push(line(`Executing: ${runtime.execCommand} -> PASS (${replayed.hash})`, "muted"));
  }
  if (item.action === "edit") {
    runtime.currentItem = item;
    runtime.waitingForEdit = true;
    state.operation = { type: "rebasing", runtime };
    out.push(
      line(`Stopped at ${replayed.hash}... ${replayed.message.split("\n")[0] ?? ""}`, "warning"),
      line("Amend with 'git commit --amend', then run 'git rebase --continue'.", "muted"),
    );
    return ok(state, out, events);
  }
  return undefined;
}

function createReplayedCommit(
  state: RepoState,
  item: RebaseTodoItem,
  src: CommitNode,
  currentHead: string | null,
  newTree: Record<string, string>,
): { commit: CommitNode; squashed: boolean } {
  const prev = currentHead ? state.commits[currentHead] : undefined;
  if ((item.action === "squash" || item.action === "fixup") && prev) {
    const commit = createCommitObject(state, {
      parents: [...prev.parents],
      tree: newTree,
      message: item.action === "fixup" ? prev.message : `${prev.message}\n\n${item.message}`,
      author: prev.author,
      email: prev.email,
      testStatus: src.testStatus === "fail" ? "fail" : (prev.testStatus ?? "pass"),
    });
    return { commit, squashed: true };
  }
  const commit = createCommitObject(state, {
    parents: currentHead ? [currentHead] : [],
    tree: newTree,
    message: item.message,
    author: src.author,
    email: src.email,
    testStatus: src.testStatus ?? "pass",
  });
  return { commit, squashed: false };
}

function replayRebaseItem(
  state: RepoState,
  runtime: RebaseRuntimeState,
  item: RebaseTodoItem,
  strategyOption: "ours" | "theirs" | undefined,
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): { stop?: ExecutionResult; oldHash?: string; newHash?: string } {
  const src = state.commits[item.hash];
  if (!src) return { stop: err(state, `fatal: commit ${item.hash} not found during rebase`) };
  const wt = getActiveWorktree(state);
  const currentHead = getHeadCommitHash(state);
  const baseTree = src.parents[0] ? (state.commits[src.parents[0]]?.tree ?? {}) : {};
  const oursTree = currentHead ? (state.commits[currentHead]?.tree ?? {}) : treeFromIndex(wt.index);
  const merged = applyThreeWayTreeMerge(
    state,
    baseTree,
    oursTree,
    src.tree,
    "HEAD",
    `${item.hash} (${item.message.split("\n")[0] ?? ""})`,
    strategyOption,
  );
  if (merged.conflictedPaths.length > 0) {
    return {
      stop: pauseRebaseConflict(
        state,
        runtime,
        item,
        merged.conflictedPaths,
        merged.rerereReplayed,
        out,
        events,
      ),
    };
  }
  const { commit, squashed } = createReplayedCommit(
    state,
    item,
    src,
    currentHead,
    treeFromIndex(wt.index),
  );
  wt.head = { type: "detached", commit: commit.hash };
  if (squashed) return { oldHash: item.hash, newHash: commit.hash };
  const stop = checkRebasePostHooks(state, runtime, item, commit, out, events);
  return stop ? { stop } : { oldHash: item.hash, newHash: commit.hash };
}

function finalizeRebaseRuntime(
  state: RepoState,
  runtime: RebaseRuntimeState,
  oldHashes: string[],
  newHashes: string[],
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): ExecutionResult {
  const finalTip = getHeadCommitHash(state) ?? runtime.onto;
  if (runtime.originalBranch) {
    setBranchTip(state, runtime.originalBranch, finalTip);
    getActiveWorktree(state).head = { type: "branch", name: runtime.originalBranch };
  }
  state.operation = { type: "idle" };
  state.rebaseHead = null;
  recordReflog(
    state,
    finalTip,
    "rebase (finish)",
    `returning to refs/heads/${runtime.originalBranch ?? "HEAD"}`,
    runtime.originalBranch,
  );
  const shouldPop = Boolean(runtime.autostashApplied && state.stash.length > 0);
  const finalState = shouldPop ? runAutoStash(state, "pop") : state;
  if (shouldPop) out.push(line("Applied autostash.", "muted"));
  events.push({ type: "commits-rebased", oldHashes, newHashes });
  out.push(
    line(
      `Successfully rebased and updated refs/heads/${runtime.originalBranch ?? "HEAD"}.`,
      "success",
    ),
  );
  return ok(finalState, out, events);
}

function continueRebaseRuntime(
  state: RepoState,
  runtime: RebaseRuntimeState,
  strategyOption?: "ours" | "theirs",
): ExecutionResult {
  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];
  const oldHashes: string[] = [];
  const newHashes: string[] = [];

  while (runtime.remaining.length > 0) {
    const item = runtime.remaining.shift();
    if (!item) break;
    if (item.action === "drop") {
      out.push(line(`Dropped ${item.hash} ${item.message.split("\n")[0] ?? ""}`, "muted"));
      continue;
    }
    const step = replayRebaseItem(state, runtime, item, strategyOption, out, events);
    if (step.stop) return step.stop;
    if (step.oldHash && step.newHash) {
      oldHashes.push(step.oldHash);
      newHashes.push(step.newHash);
    }
  }
  return finalizeRebaseRuntime(state, runtime, oldHashes, newHashes, out, events);
}

export function runReflog(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0];
  if (sub === "expire")
    return ok(state, [line("Reflog entries checked; recent entries preserved.", "muted")]);
  const refTarget = sub === "show" ? (parsed.args[1] ?? "HEAD") : (sub ?? "HEAD");
  const entries = refTarget === "HEAD" ? state.reflog : (state.branchReflogs[refTarget] ?? []);
  const limitRaw = getFlagString(parsed, "max-count");
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 20;
  const out = entries
    .slice(0, Number.isNaN(limit) ? 20 : limit)
    .map((e, i) =>
      line(
        `${e.hash} ${refTarget}@{${i}}: ${e.action}: ${e.message}`,
        i === 0 ? "accent" : "default",
      ),
    );
  return out.length === 0
    ? err(state, `fatal: no reflog entries for '${refTarget}'`)
    : ok(state, out);
}

export type RebaseCommitNode = CommitNode;
