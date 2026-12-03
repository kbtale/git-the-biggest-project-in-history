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
import { runStash } from "./staging";

function line(text: string, tone: TerminalLine["tone"] = "default"): TerminalLine {
  return { text, tone };
}

function err(state: RepoState, message: string, coachTip?: string): ExecutionResult {
  return {
    nextState: state,
    lines: [line(message, "error")],
    exitCode: 1,
    events: [],
    ...(coachTip ? { coachTip } : {}),
  };
}

export function runReset(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const soft = getFlagBool(parsed, "soft");
  const hard = getFlagBool(parsed, "hard");
  const keep = getFlagBool(parsed, "keep");
  const merge = getFlagBool(parsed, "merge");
  const mixed = getFlagBool(parsed, "mixed") || (!soft && !hard && !keep && !merge);

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);

  if (parsed.pathspecs.length > 0) {
    const revRef = parsed.args[0] ?? "HEAD";
    const revHash = resolveRevision(next, revRef);
    if (!revHash) return err(state, `fatal: ambiguous argument '${revRef}': unknown revision`);
    const revTree = next.commits[revHash]?.tree ?? {};
    const allPaths = new Set<string>([...Object.keys(wt.index), ...Object.keys(revTree)]);
    for (const path of allPaths) {
      if (!matchesPathspec(path, parsed.pathspecs)) continue;
      const val = revTree[path];
      if (val === undefined) {
        delete wt.index[path];
      } else {
        wt.index[path] = { mode: "normal", content: val };
      }
    }
    return {
      nextState: next,
      lines: [line(`Unstaged changes after reset from ${revRef}.`, "success")],
      exitCode: 0,
      events: [],
    };
  }

  const targetRef = parsed.args[0] ?? "HEAD";
  const targetHash = resolveRevision(next, targetRef);
  if (!targetHash) {
    return err(state, `fatal: ambiguous argument '${targetRef}': unknown revision`);
  }
  const targetCommit = next.commits[targetHash];
  if (!targetCommit) {
    return err(state, `fatal: bad object ${targetRef}`);
  }

  const prevHash = getHeadCommitHash(next);
  const branchName = getHeadBranchName(next);
  const prevTree = getHeadTree(next);

  if (keep) {
    for (const path of Object.keys(wt.workingTree)) {
      const changedInReset = prevTree[path] !== targetCommit.tree[path];
      const changedLocally = wt.workingTree[path] !== prevTree[path];
      if (changedInReset && changedLocally) {
        return err(
          state,
          `error: Entry '${path}' not uptodate. Cannot merge.\nfatal: Could not reset index file to revision '${targetRef}'.`,
        );
      }
    }
  }

  next.origHead = prevHash;
  if (branchName) {
    setBranchTip(next, branchName, targetHash);
  } else {
    wt.head = { type: "detached", commit: targetHash };
  }

  if (mixed) {
    wt.index = buildIndexFromTree(targetCommit.tree);
  } else if (hard || keep || merge) {
    const untracked = createSafeRecord<string>();
    for (const path of Object.keys(wt.workingTree)) {
      if (prevTree[path] === undefined && wt.index[path] === undefined) {
        const val = wt.workingTree[path];
        if (val !== undefined) untracked[path] = val;
      }
    }
    wt.workingTree = { ...cloneStringRecord(targetCommit.tree), ...untracked };
    wt.index = buildIndexFromTree(targetCommit.tree);
    next.operation = { type: "idle" };
    next.mergeHead = null;
    next.cherryPickHead = null;
    next.rebaseHead = null;
  }

  recordReflog(next, targetHash, "reset", `moving to ${targetRef}`, branchName);
  const events: GraphAnimationEvent[] =
    branchName && prevHash
      ? [{ type: "branch-moved", name: branchName, from: prevHash, to: targetHash }]
      : [{ type: "head-moved", from: prevHash, to: targetHash }];

  const subject = targetCommit.message.split("\n")[0] ?? "";
  return {
    nextState: next,
    lines: [
      line(
        hard
          ? `HEAD is now at ${targetHash} ${subject}`
          : `Moved ${branchName ?? "HEAD"} to ${targetHash} (${soft ? "--soft" : keep ? "--keep" : merge ? "--merge" : "--mixed"})`,
        "success",
      ),
    ],
    exitCode: 0,
    events,
  };
}

export function buildAutosquashOrder(items: RebaseTodoItem[]): RebaseTodoItem[] {
  const result: RebaseTodoItem[] = [];
  const deferred: RebaseTodoItem[] = [];

  for (const item of items) {
    const subject = item.message.split("\n")[0] ?? "";
    if (subject.startsWith("fixup! ") || subject.startsWith("squash! ")) {
      deferred.push(item);
    } else {
      result.push({ ...item });
    }
  }

  for (const fixItem of deferred) {
    const subject = fixItem.message.split("\n")[0] ?? "";
    const isFixup = subject.startsWith("fixup! ");
    const targetPrefix = subject.slice(isFixup ? 7 : 8).trim();
    const targetIdx = result.findIndex((r) =>
      (r.message.split("\n")[0] ?? "").startsWith(targetPrefix),
    );
    const transformed: RebaseTodoItem = {
      ...fixItem,
      action: isFixup ? "fixup" : "squash",
    };
    if (targetIdx !== -1) {
      let insertAt = targetIdx + 1;
      while (
        insertAt < result.length &&
        (result[insertAt]?.action === "fixup" || result[insertAt]?.action === "squash")
      ) {
        insertAt++;
      }
      result.splice(insertAt, 0, transformed);
    } else {
      result.push(transformed);
    }
  }

  return result;
}

export function runRebase(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const abort = getFlagBool(parsed, "abort");
  const cont = getFlagBool(parsed, "continue");
  const skip = getFlagBool(parsed, "skip");
  const interactive = getFlagBool(parsed, "interactive");
  const ontoRef = getFlagString(parsed, "onto");
  const autosquash =
    getFlagBool(parsed, "autosquash") || state.config["rebase.autosquash"] === "true";
  const autostash = getFlagBool(parsed, "autostash") || state.config["rebase.autostash"] === "true";
  const execCmd = getFlagString(parsed, "exec");
  const rootFlag = getFlagBool(parsed, "root");
  const strategyOpt = getFlagString(parsed, "strategy-option");
  const validOpt = strategyOpt === "ours" || strategyOpt === "theirs" ? strategyOpt : undefined;

  if (abort) {
    const next = cloneRepoState(state);
    const op = next.operation;
    if (op.type !== "rebasing" && op.type !== "interactive-rebase-plan") {
      return err(state, "fatal: No rebase in progress?");
    }
    const wt = getActiveWorktree(next);
    const origBranch = op.type === "rebasing" ? op.runtime.originalBranch : op.originalBranch;
    const origCommit =
      op.type === "rebasing" ? op.runtime.originalHeadCommit : op.originalHeadCommit;
    const hadAutostash = op.type === "rebasing" ? op.runtime.autostashApplied : op.autostashApplied;

    if (origBranch) {
      setBranchTip(next, origBranch, origCommit);
      wt.head = { type: "branch", name: origBranch };
    } else {
      wt.head = { type: "detached", commit: origCommit };
    }
    applyWorktreeCheckout(next, next.commits[origCommit]?.tree ?? {});
    next.operation = { type: "idle" };
    next.rebaseHead = null;

    let finalState = next;
    if (hadAutostash && finalState.stash.length > 0) {
      const popped = runStash(finalState, {
        raw: "git stash pop",
        program: "git",
        subcommand: "stash",
        flags: {},
        args: ["pop"],
        pathspecs: [],
        tokens: ["git", "stash", "pop"],
      });
      finalState = popped.nextState;
    }

    return {
      nextState: finalState,
      lines: [line("Rebase aborted. Original branch tip restored.", "warning")],
      exitCode: 0,
      events: [],
    };
  }

  if (skip) {
    if (state.operation.type !== "rebasing") {
      return err(state, "fatal: No rebase in progress?");
    }
    const next = cloneRepoState(state);
    const headHash = getHeadCommitHash(next);
    if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
    if (next.operation.type !== "rebasing") return err(state, "fatal: invalid rebase state");
    next.operation.runtime.currentItem = null;
    next.operation.runtime.waitingForEdit = false;
    return continueRebaseRuntime(next, next.operation.runtime, validOpt);
  }

  if (cont) {
    if (state.operation.type !== "rebasing") {
      return err(state, "fatal: No rebase in progress?");
    }
    if (hasConflicts(state)) {
      return err(state, `error: Resolve conflicts first: ${getConflictedPaths(state).join(", ")}`);
    }
    const next = cloneRepoState(state);
    if (next.operation.type !== "rebasing") return err(state, "fatal: invalid rebase state");
    const runtime = next.operation.runtime;
    const wt = getActiveWorktree(next);
    const headHash = getHeadCommitHash(next);
    const out: TerminalLine[] = [];
    const events: GraphAnimationEvent[] = [];

    if (runtime.currentItem && !runtime.waitingForEdit) {
      const item = runtime.currentItem;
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
        line(
          `[detached HEAD ${committed.hash}] ${committed.message.split("\n")[0] ?? ""}`,
          "success",
        ),
      );
    }

    runtime.currentItem = null;
    runtime.waitingForEdit = false;
    const res = continueRebaseRuntime(next, runtime, validOpt);
    return {
      ...res,
      lines: [...out, ...res.lines],
      events: [...events, ...res.events],
    };
  }

  let workingState = cloneRepoState(state);
  let autostashApplied = false;
  if (isWorkingTreeDirty(workingState, false)) {
    if (!autostash) {
      return err(
        state,
        "error: cannot rebase: You have unstaged or uncommitted changes.\nPlease commit or stash them.",
        "Pass --autostash to automatically stash and restore local changes around the rebase.",
      );
    }
    const stashed = runStash(workingState, {
      raw: "git stash push",
      program: "git",
      subcommand: "stash",
      flags: {},
      args: ["push"],
      pathspecs: [],
      tokens: ["git", "stash", "push"],
    });
    workingState = stashed.nextState;
    autostashApplied = true;
  }

  const upstreamArg = parsed.args[0];
  const branchArg = parsed.args[1];

  if (branchArg) {
    const branchTip = workingState.branches[branchArg];
    if (!branchTip) {
      return err(state, `fatal: invalid branch '${branchArg}'`);
    }
    const wt = getActiveWorktree(workingState);
    wt.head = { type: "branch", name: branchArg };
    applyWorktreeCheckout(workingState, workingState.commits[branchTip]?.tree ?? {});
  }

  const originalBranch = getHeadBranchName(workingState);
  const originalHeadCommit = getHeadCommitHash(workingState);
  if (!originalHeadCommit) {
    return err(state, "fatal: cannot rebase an unborn branch");
  }

  let upstreamHash: string | null = null;
  if (rootFlag) {
    upstreamHash = null;
  } else if (upstreamArg) {
    upstreamHash = resolveRevision(workingState, upstreamArg);
    if (!upstreamHash) return err(state, `fatal: invalid upstream '${upstreamArg}'`);
  } else if (originalBranch && workingState.branchUpstreams[originalBranch]) {
    upstreamHash = resolveRevision(
      workingState,
      workingState.branchUpstreams[originalBranch] ?? "",
    );
  } else {
    return err(state, "usage: git rebase [-i] [--onto <newbase>] <upstream> [<branch>]");
  }

  const ontoHash = ontoRef ? resolveRevision(workingState, ontoRef) : upstreamHash;
  if (!ontoHash && !rootFlag) {
    return err(state, `fatal: invalid target base '${ontoRef ?? upstreamArg ?? ""}'`);
  }

  const effectiveBase = upstreamHash
    ? ontoRef
      ? upstreamHash
      : findMergeBase(workingState, upstreamHash, originalHeadCommit)
    : null;
  const commitsToReplay = getFirstParentChain(workingState, effectiveBase, originalHeadCommit);

  if (commitsToReplay.length === 0 && !interactive) {
    if (ontoHash && isAncestor(workingState, originalHeadCommit, ontoHash)) {
      if (originalBranch) setBranchTip(workingState, originalBranch, ontoHash);
      else getActiveWorktree(workingState).head = { type: "detached", commit: ontoHash };
      applyWorktreeCheckout(workingState, workingState.commits[ontoHash]?.tree ?? {});
      return {
        nextState: workingState,
        lines: [line(`Fast-forwarded ${originalBranch ?? "HEAD"} to ${ontoHash}.`, "success")],
        exitCode: 0,
        events: [],
      };
    }
    return {
      nextState: workingState,
      lines: [line(`Current branch ${originalBranch ?? "HEAD"} is up to date.`, "muted")],
      exitCode: 0,
      events: [],
    };
  }

  let todoItems: RebaseTodoItem[] = commitsToReplay.map((hash) => ({
    action: "pick",
    hash,
    message: workingState.commits[hash]?.message ?? "",
  }));

  if (autosquash) {
    todoItems = buildAutosquashOrder(todoItems);
  }

  if (interactive) {
    const baseTarget =
      ontoHash ??
      (commitsToReplay[0] ? (workingState.commits[commitsToReplay[0]]?.parents[0] ?? "") : "");
    workingState.operation = {
      type: "interactive-rebase-plan",
      base: baseTarget,
      onto: baseTarget,
      originalBranch,
      originalHeadCommit,
      items: todoItems,
      autosquash,
      ...(execCmd ? { execCommand: execCmd } : {}),
      autostashApplied,
    };
    return {
      nextState: workingState,
      lines: [
        line(
          `Opened interactive rebase plan for ${todoItems.length} commit(s)${autosquash ? " (--autosquash applied)" : ""}.`,
          "accent",
        ),
      ],
      exitCode: 0,
      events: [],
      uiAction: {
        type: "open-rebase-editor",
        base: baseTarget,
        items: todoItems,
        autosquash,
      },
    };
  }

  const runtime: RebaseRuntimeState = {
    onto: ontoHash ?? "",
    originalBranch,
    originalHeadCommit,
    remaining: todoItems,
    currentItem: null,
    ...(execCmd ? { execCommand: execCmd } : {}),
    autostashApplied,
  };

  workingState.origHead = originalHeadCommit;
  const wt = getActiveWorktree(workingState);
  if (runtime.onto) {
    wt.head = { type: "detached", commit: runtime.onto };
    applyWorktreeCheckout(workingState, workingState.commits[runtime.onto]?.tree ?? {});
  }

  return continueRebaseRuntime(workingState, runtime, validOpt);
}

export function applyInteractiveRebasePlan(
  state: RepoState,
  items: RebaseTodoItem[],
): ExecutionResult {
  if (state.operation.type !== "interactive-rebase-plan") {
    return err(state, "fatal: no interactive rebase plan is active");
  }
  const next = cloneRepoState(state);
  const op = next.operation;
  if (op.type !== "interactive-rebase-plan") {
    return err(state, "fatal: invalid interactive rebase state");
  }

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

    const srcCommit = state.commits[item.hash];
    if (!srcCommit) return err(state, `fatal: commit ${item.hash} not found during rebase`);

    const parentHash = srcCommit.parents[0];
    const baseTree = parentHash ? (state.commits[parentHash]?.tree ?? {}) : {};
    const wt = getActiveWorktree(state);
    const currentHead = getHeadCommitHash(state);
    const oursTree = currentHead
      ? (state.commits[currentHead]?.tree ?? {})
      : treeFromIndex(wt.index);

    const merged = applyThreeWayTreeMerge(
      state,
      baseTree,
      oursTree,
      srcCommit.tree,
      "HEAD",
      `${item.hash} (${item.message.split("\n")[0] ?? ""})`,
      strategyOption,
    );

    if (merged.conflictedPaths.length > 0) {
      runtime.currentItem = item;
      state.rebaseHead = item.hash;
      state.operation = { type: "rebasing", runtime };
      for (const p of merged.conflictedPaths) {
        out.push(line(`CONFLICT (content): Merge conflict in ${p}`, "error"));
      }
      for (const p of merged.rerereReplayed) {
        out.push(line(`Resolved '${p}' using previous resolution.`, "accent"));
        events.push({ type: "rerere-replayed", path: p });
      }
      out.push(
        line(
          "Resolve all conflicts, stage with 'git add', then run 'git rebase --continue'.",
          "warning",
        ),
      );
      events.push({ type: "conflict-triggered", paths: merged.conflictedPaths });
      return {
        nextState: state,
        lines: out,
        exitCode: 1,
        events,
        ...(merged.rerereReplayed.length < merged.conflictedPaths.length
          ? { uiAction: { type: "open-conflict-resolver", paths: merged.conflictedPaths } }
          : {}),
      };
    }

    const newTree = treeFromIndex(wt.index);
    if ((item.action === "squash" || item.action === "fixup") && currentHead) {
      const prevCommit = state.commits[currentHead];
      if (prevCommit) {
        const combinedMessage =
          item.action === "fixup" ? prevCommit.message : `${prevCommit.message}\n\n${item.message}`;
        const squashed = createCommitObject(state, {
          parents: [...prevCommit.parents],
          tree: newTree,
          message: combinedMessage,
          author: prevCommit.author,
          email: prevCommit.email,
          testStatus: srcCommit.testStatus === "fail" ? "fail" : (prevCommit.testStatus ?? "pass"),
        });
        wt.head = { type: "detached", commit: squashed.hash };
        oldHashes.push(item.hash);
        newHashes.push(squashed.hash);
        continue;
      }
    }

    const replayed = createCommitObject(state, {
      parents: currentHead ? [currentHead] : [],
      tree: newTree,
      message: item.message,
      author: srcCommit.author,
      email: srcCommit.email,
      testStatus: srcCommit.testStatus ?? "pass",
    });
    wt.head = { type: "detached", commit: replayed.hash };
    oldHashes.push(item.hash);
    newHashes.push(replayed.hash);

    if (runtime.execCommand === "test" || runtime.execCommand === "npm test") {
      if (replayed.testStatus === "fail") {
        runtime.currentItem = item;
        runtime.waitingForEdit = true;
        state.operation = { type: "rebasing", runtime };
        out.push(line(`Executing: ${runtime.execCommand}`, "muted"));
        out.push(
          line(`FAIL at ${replayed.hash} (${replayed.message.split("\n")[0] ?? ""})`, "error"),
        );
        out.push(
          line("Stopped for --exec failure. Fix and run 'git rebase --continue'.", "warning"),
        );
        return { nextState: state, lines: out, exitCode: 1, events };
      }
      out.push(line(`Executing: ${runtime.execCommand} -> PASS (${replayed.hash})`, "muted"));
    }

    if (item.action === "edit") {
      runtime.currentItem = item;
      runtime.waitingForEdit = true;
      state.operation = { type: "rebasing", runtime };
      out.push(
        line(`Stopped at ${replayed.hash}... ${replayed.message.split("\n")[0] ?? ""}`, "warning"),
      );
      out.push(line("Amend with 'git commit --amend', then run 'git rebase --continue'.", "muted"));
      return { nextState: state, lines: out, exitCode: 0, events };
    }
  }

  const finalTip = getHeadCommitHash(state) ?? runtime.onto;
  const wt = getActiveWorktree(state);
  if (runtime.originalBranch) {
    setBranchTip(state, runtime.originalBranch, finalTip);
    wt.head = { type: "branch", name: runtime.originalBranch };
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

  let finalState = state;
  if (runtime.autostashApplied && finalState.stash.length > 0) {
    const popped = runStash(finalState, {
      raw: "git stash pop",
      program: "git",
      subcommand: "stash",
      flags: {},
      args: ["pop"],
      pathspecs: [],
      tokens: ["git", "stash", "pop"],
    });
    finalState = popped.nextState;
    out.push(line("Applied autostash.", "muted"));
  }

  events.push({ type: "commits-rebased", oldHashes, newHashes });
  out.push(
    line(
      `Successfully rebased and updated refs/heads/${runtime.originalBranch ?? "HEAD"}.`,
      "success",
    ),
  );
  return { nextState: finalState, lines: out, exitCode: 0, events };
}

export function runReflog(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0];
  if (sub === "expire") {
    return {
      nextState: state,
      lines: [line("Reflog entries checked; recent entries preserved.", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  const refTarget = sub === "show" ? (parsed.args[1] ?? "HEAD") : (sub ?? "HEAD");
  const entries = refTarget === "HEAD" ? state.reflog : (state.branchReflogs[refTarget] ?? []);

  const maxRaw = getFlagString(parsed, "max-count");
  const limit = maxRaw ? Number.parseInt(maxRaw, 10) : 20;
  const sliced = entries.slice(0, Number.isNaN(limit) ? 20 : limit);

  const out: TerminalLine[] = sliced.map((entry, idx) =>
    line(
      `${entry.hash} ${refTarget}@{${idx}}: ${entry.action}: ${entry.message}`,
      idx === 0 ? "accent" : "default",
    ),
  );

  if (out.length === 0) {
    return err(state, `fatal: no reflog entries for '${refTarget}'`);
  }
  return { nextState: state, lines: out, exitCode: 0, events: [] };
}

export type RebaseCommitNode = CommitNode;
