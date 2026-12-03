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
import type { ExecutionResult, GraphAnimationEvent, RepoState, TerminalLine } from "../types";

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

export interface TreeMergeOutput {
  conflictedPaths: string[];
  rerereReplayed: string[];
  mergedTree: Record<string, string>;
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
  const allPaths = new Set<string>([
    ...Object.keys(baseTree),
    ...Object.keys(oursTree),
    ...Object.keys(theirsTree),
  ]);
  const conflictStyle = state.config["merge.conflictstyle"] ?? "merge";
  const rerereEnabled = state.config["rerere.enabled"] === "true";
  const conflictedPaths: string[] = [];
  const rerereReplayed: string[] = [];
  const mergedTree = createSafeRecord<string>();

  for (const path of [...allPaths].sort()) {
    const base = baseTree[path] ?? null;
    const ours = oursTree[path] ?? null;
    const theirs = theirsTree[path] ?? null;

    if (ours === theirs) {
      if (ours !== null) {
        mergedTree[path] = ours;
        wt.workingTree[path] = ours;
        wt.index[path] = { mode: "normal", content: ours };
      } else {
        delete wt.workingTree[path];
        delete wt.index[path];
      }
      continue;
    }

    if (ours === base) {
      if (theirs !== null) {
        mergedTree[path] = theirs;
        wt.workingTree[path] = theirs;
        wt.index[path] = { mode: "normal", content: theirs };
      } else {
        delete wt.workingTree[path];
        delete wt.index[path];
      }
      continue;
    }

    if (theirs === base) {
      if (ours !== null) {
        mergedTree[path] = ours;
        wt.workingTree[path] = ours;
        wt.index[path] = { mode: "normal", content: ours };
      } else {
        delete wt.workingTree[path];
        delete wt.index[path];
      }
      continue;
    }

    const result = mergeFileThreeWay(base, ours, theirs, oursLabel, theirsLabel, {
      ...(strategyOption ? { strategyOption } : {}),
      conflictStyle,
    });

    if (!result.hasConflict) {
      mergedTree[path] = result.merged;
      wt.workingTree[path] = result.merged;
      wt.index[path] = { mode: "normal", content: result.merged };
      continue;
    }

    const fingerprint = computeConflictFingerprint(base, ours, theirs);
    const cached = rerereEnabled ? state.rerere[fingerprint] : undefined;
    if (cached?.resolved && cached.postimage !== null) {
      mergedTree[path] = cached.postimage;
      wt.workingTree[path] = cached.postimage;
      wt.index[path] = {
        mode: "conflict",
        base,
        ours,
        theirs,
        oursLabel,
        theirsLabel,
      };
      rerereReplayed.push(path);
      conflictedPaths.push(path);
      continue;
    }

    if (rerereEnabled && !state.rerere[fingerprint]) {
      state.rerere[fingerprint] = {
        fingerprint,
        path,
        preimage: result.merged,
        postimage: null,
        resolved: false,
      };
    }

    wt.workingTree[path] = result.merged;
    wt.index[path] = {
      mode: "conflict",
      base,
      ours,
      theirs,
      oursLabel,
      theirsLabel,
    };
    conflictedPaths.push(path);
  }

  return { conflictedPaths, rerereReplayed, mergedTree };
}

export function applyWorktreeCheckout(state: RepoState, targetTree: Record<string, string>): void {
  const wt = getActiveWorktree(state);
  const currentHeadTree = getHeadTree(state);
  const untracked = createSafeRecord<string>();
  for (const path of Object.keys(wt.workingTree)) {
    if (currentHeadTree[path] === undefined && wt.index[path] === undefined) {
      const val = wt.workingTree[path];
      if (val !== undefined) untracked[path] = val;
    }
  }
  wt.workingTree = { ...cloneStringRecord(targetTree), ...untracked };
  wt.index = buildIndexFromTree(targetTree);
}

export function runBranch(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const showAll = getFlagBool(parsed, "all");
  const showRemotes = getFlagBool(parsed, "remotes");
  const verbose = getFlagBool(parsed, "verbose");
  const veryVerbose = getFlagBool(parsed, "very-verbose");
  const del = getFlagBool(parsed, "delete");
  const forceDel = getFlagBool(parsed, "force-delete");
  const move = getFlagBool(parsed, "move");
  const forceMove = getFlagBool(parsed, "force-move");
  const force = getFlagBool(parsed, "force");
  const mergedFilter = getFlagBool(parsed, "merged");
  const noMergedFilter = getFlagBool(parsed, "no-merged");
  const containsRev = getFlagString(parsed, "contains");
  const setUpstream = getFlagString(parsed, "set-upstream-to");
  const unsetUpstream = getFlagBool(parsed, "unset-upstream");

  if (setUpstream) {
    const branch = parsed.args[0] ?? getHeadBranchName(state);
    if (!branch || !state.branches[branch]) {
      return err(state, "fatal: cannot set upstream on detached HEAD or missing branch");
    }
    if (!resolveRevision(state, setUpstream)) {
      return err(state, `fatal: the requested upstream branch '${setUpstream}' does not exist`);
    }
    const next = cloneRepoState(state);
    next.branchUpstreams[branch] = setUpstream;
    return {
      nextState: next,
      lines: [line(`branch '${branch}' set up to track '${setUpstream}'.`, "success")],
      exitCode: 0,
      events: [],
    };
  }

  if (unsetUpstream) {
    const branch = parsed.args[0] ?? getHeadBranchName(state);
    if (!branch) return err(state, "fatal: cannot unset upstream on detached HEAD");
    const next = cloneRepoState(state);
    delete next.branchUpstreams[branch];
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  if (del || forceDel) {
    const targets = parsed.args;
    if (targets.length === 0) return err(state, "fatal: branch name required");
    const next = cloneRepoState(state);
    const activeBranch = getHeadBranchName(next);
    const headHash = getHeadCommitHash(next);
    const out: TerminalLine[] = [];
    const events: GraphAnimationEvent[] = [];

    for (const target of targets) {
      if (target === activeBranch) {
        return err(state, `error: Cannot delete branch '${target}' checked out at active worktree`);
      }
      const tip = next.branches[target];
      if (!tip) {
        return err(state, `error: branch '${target}' not found.`);
      }
      if (!forceDel && headHash && !isAncestor(next, tip, headHash)) {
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
    return { nextState: next, lines: out, exitCode: 0, events };
  }

  if (move || forceMove) {
    const next = cloneRepoState(state);
    const active = getHeadBranchName(next);
    const oldName = parsed.args.length >= 2 ? (parsed.args[0] ?? "") : (active ?? "");
    const newName = parsed.args.length >= 2 ? (parsed.args[1] ?? "") : (parsed.args[0] ?? "");
    if (!oldName || !newName || !isValidBranchName(newName)) {
      return err(state, "fatal: invalid branch name for rename");
    }
    const tip = next.branches[oldName];
    if (!tip) return err(state, `error: refname refs/heads/${oldName} not found`);
    if (next.branches[newName] && !forceMove) {
      return err(state, `fatal: A branch named '${newName}' already exists.`);
    }
    delete next.branches[oldName];
    setBranchTip(next, newName, tip);
    if (next.branchUpstreams[oldName]) {
      next.branchUpstreams[newName] = next.branchUpstreams[oldName] ?? "";
      delete next.branchUpstreams[oldName];
    }
    const wt = getActiveWorktree(next);
    if (wt.head.type === "branch" && wt.head.name === oldName) {
      wt.head = { type: "branch", name: newName };
    }
    return {
      nextState: next,
      lines: [line(`Renamed branch '${oldName}' to '${newName}'.`, "success")],
      exitCode: 0,
      events: [
        { type: "branch-deleted", name: oldName },
        { type: "branch-created", name: newName, target: tip },
      ],
    };
  }

  if (parsed.args.length > 0 && !mergedFilter && !noMergedFilter && !containsRev) {
    const name = parsed.args[0] ?? "";
    const startPoint = parsed.args[1] ?? "HEAD";
    if (!isValidBranchName(name)) {
      return err(state, `fatal: '${name}' is not a valid branch name`);
    }
    if (state.branches[name] && !force) {
      return err(state, `fatal: a branch named '${name}' already exists`);
    }
    const targetHash = resolveRevision(state, startPoint);
    if (!targetHash) {
      return err(state, `fatal: not a valid object name: '${startPoint}'`);
    }
    const next = cloneRepoState(state);
    setBranchTip(next, name, targetHash);
    return {
      nextState: next,
      lines: [],
      exitCode: 0,
      events: [{ type: "branch-created", name, target: targetHash }],
    };
  }

  const headBranch = getHeadBranchName(state);
  const headHash = getHeadCommitHash(state);
  const containsHash = containsRev ? resolveRevision(state, containsRev) : null;
  if (containsRev && !containsHash) {
    return err(state, `error: malformed object name ${containsRev}`);
  }

  const out: TerminalLine[] = [];
  if (!showRemotes) {
    for (const name of Object.keys(state.branches).sort()) {
      const tip = state.branches[name] ?? "";
      if (mergedFilter && headHash && !isAncestor(state, tip, headHash)) continue;
      if (noMergedFilter && headHash && isAncestor(state, tip, headHash)) continue;
      if (containsHash && !isAncestor(state, containsHash, tip)) continue;

      const prefix = name === headBranch ? "* " : "  ";
      if (verbose || veryVerbose) {
        const subject = state.commits[tip]?.message.split("\n")[0] ?? "";
        let upstreamInfo = "";
        if (veryVerbose && state.branchUpstreams[name]) {
          const upRef = state.branchUpstreams[name] ?? "";
          const upHash = resolveRevision(state, upRef);
          if (upHash) {
            const { ahead, behind } = getAheadBehind(state, tip, upHash);
            const parts: string[] = [];
            if (ahead > 0) parts.push(`ahead ${ahead}`);
            if (behind > 0) parts.push(`behind ${behind}`);
            upstreamInfo = parts.length > 0 ? `[${upRef}: ${parts.join(", ")}] ` : `[${upRef}] `;
          }
        }
        out.push(
          line(
            `${prefix}${name.padEnd(22)} ${tip} ${upstreamInfo}${subject}`,
            name === headBranch ? "success" : "default",
          ),
        );
      } else {
        out.push(line(`${prefix}${name}`, name === headBranch ? "success" : "default"));
      }
    }
  }

  if (showRemotes || showAll) {
    for (const remoteName of Object.keys(state.remotes).sort()) {
      const remote = state.remotes[remoteName];
      if (!remote) continue;
      for (const b of Object.keys(remote.tracking).sort()) {
        out.push(line(`  remotes/${remoteName}/${b}`, "muted"));
      }
    }
  }

  return { nextState: state, lines: out, exitCode: 0, events: [] };
}

export function runSwitchOrCheckout(
  state: RepoState,
  parsed: ParsedCommand,
  isSwitch: boolean,
): ExecutionResult {
  const ours = getFlagBool(parsed, "ours");
  const theirs = getFlagBool(parsed, "theirs");
  const force = getFlagBool(parsed, "force");

  if (!isSwitch && (ours || theirs || parsed.pathspecs.length > 0)) {
    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    const paths = parsed.pathspecs.length > 0 ? parsed.pathspecs : parsed.args;
    const revArg = parsed.pathspecs.length > 0 ? parsed.args[0] : undefined;
    const revHash = revArg ? resolveRevision(next, revArg) : null;
    if (revArg && !revHash) {
      return err(state, `error: pathspec '${revArg}' did not match any known revision`);
    }
    const sourceTree = revHash ? (next.commits[revHash]?.tree ?? {}) : getHeadTree(next);

    for (const rawTarget of paths) {
      const path = safePath(rawTarget);
      if (!path) continue;
      const idxEntry = wt.index[path];
      if ((ours || theirs) && idxEntry?.mode === "conflict") {
        const picked = ours ? idxEntry.ours : idxEntry.theirs;
        if (picked !== null) wt.workingTree[path] = picked;
        continue;
      }
      const val = sourceTree[path];
      if (val !== undefined) {
        wt.workingTree[path] = val;
        if (revHash) wt.index[path] = { mode: "normal", content: val };
      }
    }
    return {
      nextState: next,
      lines: [
        line(
          `Updated ${paths.length} path(s) from ${revArg ?? (ours ? "ours" : theirs ? "theirs" : "index")}`,
          "success",
        ),
      ],
      exitCode: 0,
      events: [],
    };
  }

  const createBranch = isSwitch ? getFlagString(parsed, "create") : getFlagString(parsed, "branch");
  const forceCreateBranch = isSwitch
    ? getFlagString(parsed, "force-create")
    : getFlagString(parsed, "force-branch");
  const orphanBranch = getFlagString(parsed, "orphan");
  const detachFlag = isSwitch && getFlagBool(parsed, "detach");

  const currentHash = getHeadCommitHash(state);
  const resolvedTargetForDirtyCheck = (() => {
    if (orphanBranch) return null;
    if (createBranch || forceCreateBranch) {
      return resolveRevision(state, parsed.args[0] ?? "HEAD");
    }
    const rawTarget = parsed.args[0];
    if (!rawTarget) return null;
    if (rawTarget === "-") {
      return state.previousBranch ? (state.branches[state.previousBranch] ?? null) : null;
    }
    return state.branches[rawTarget] ?? resolveRevision(state, rawTarget);
  })();

  const switchingCommits =
    resolvedTargetForDirtyCheck !== null && resolvedTargetForDirtyCheck !== currentHash;

  if (!force && switchingCommits && isWorkingTreeDirty(state, false)) {
    return err(
      state,
      "error: Your local changes to tracked files would be overwritten by checkout/switch.\nPlease commit your changes or stash them before you switch branches.",
      "Use 'git stash push -u' to shelve your work cleanly, or commit before switching.",
    );
  }

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const prevBranch = getHeadBranchName(next);
  const prevHash = getHeadCommitHash(next);
  const events: GraphAnimationEvent[] = [];

  if (orphanBranch) {
    if (!isValidBranchName(orphanBranch)) {
      return err(state, `fatal: '${orphanBranch}' is not a valid branch name`);
    }
    if (prevBranch) next.previousBranch = prevBranch;
    wt.head = { type: "branch", name: orphanBranch };
    wt.index = createSafeRecord();
    return {
      nextState: next,
      lines: [line(`Switched to a new orphan branch '${orphanBranch}'`, "success")],
      exitCode: 0,
      events: [{ type: "head-moved", from: prevHash, to: null }],
    };
  }

  const newBranchName = createBranch ?? forceCreateBranch;
  if (newBranchName) {
    if (!isValidBranchName(newBranchName)) {
      return err(state, `fatal: '${newBranchName}' is not a valid branch name`);
    }
    if (next.branches[newBranchName] && !forceCreateBranch) {
      return err(state, `fatal: a branch named '${newBranchName}' already exists`);
    }
    const startRef = parsed.args[0] ?? "HEAD";
    const startHash = resolveRevision(next, startRef);
    if (!startHash) {
      return err(state, `fatal: invalid reference: ${startRef}`);
    }
    setBranchTip(next, newBranchName, startHash);
    if (startRef.includes("/") && next.remotes[startRef.split("/")[0] ?? ""]) {
      next.branchUpstreams[newBranchName] = startRef;
    }
    if (prevBranch) next.previousBranch = prevBranch;
    wt.head = { type: "branch", name: newBranchName };
    if (startHash !== prevHash) {
      applyWorktreeCheckout(next, next.commits[startHash]?.tree ?? {});
    }
    recordReflog(
      next,
      startHash,
      "checkout",
      `moving from ${prevBranch ?? prevHash ?? "HEAD"} to ${newBranchName}`,
      newBranchName,
    );
    events.push(
      { type: "branch-created", name: newBranchName, target: startHash },
      { type: "head-moved", from: prevHash, to: startHash },
    );
    return {
      nextState: next,
      lines: [line(`Switched to a new branch '${newBranchName}'`, "success")],
      exitCode: 0,
      events,
    };
  }

  let targetArg = parsed.args[0];
  if (!targetArg) {
    return err(state, `usage: git ${isSwitch ? "switch" : "checkout"} <branch-or-commit>`);
  }
  if (targetArg === "-") {
    if (!next.previousBranch) {
      return err(state, "fatal: invalid reference: - (no previous branch recorded)");
    }
    targetArg = next.previousBranch;
  }

  if (!detachFlag && next.branches[targetArg]) {
    const targetHash = next.branches[targetArg] ?? "";
    const otherWt = Object.values(next.worktrees).find(
      (w) =>
        w.id !== next.activeWorktreeId && w.head.type === "branch" && w.head.name === targetArg,
    );
    if (otherWt) {
      return err(
        state,
        `fatal: '${targetArg}' is already checked out at '${otherWt.path}'`,
        "A branch can only be checked out in one worktree at a time.",
      );
    }
    if (prevBranch && prevBranch !== targetArg) next.previousBranch = prevBranch;
    wt.head = { type: "branch", name: targetArg };
    applyWorktreeCheckout(next, next.commits[targetHash]?.tree ?? {});
    recordReflog(
      next,
      targetHash,
      "checkout",
      `moving from ${prevBranch ?? prevHash ?? "HEAD"} to ${targetArg}`,
    );
    return {
      nextState: next,
      lines: [line(`Switched to branch '${targetArg}'`, "success")],
      exitCode: 0,
      events: [{ type: "head-moved", from: prevHash, to: targetHash }],
    };
  }

  const targetHash = resolveRevision(next, targetArg);
  if (!targetHash) {
    return err(state, `fatal: invalid reference: ${targetArg}`);
  }
  if (isSwitch && !detachFlag) {
    return err(
      state,
      `fatal: a branch is expected, got commit '${targetArg}'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.`,
      "Pass -d (--detach) with 'git switch' to enter detached HEAD mode.",
    );
  }

  if (prevBranch) next.previousBranch = prevBranch;
  wt.head = { type: "detached", commit: targetHash };
  applyWorktreeCheckout(next, next.commits[targetHash]?.tree ?? {});
  recordReflog(
    next,
    targetHash,
    "checkout",
    `moving from ${prevBranch ?? prevHash ?? "HEAD"} to ${targetHash}`,
  );
  return {
    nextState: next,
    lines: [
      line(`Note: switching to '${targetArg}'.`, "warning"),
      line(
        `HEAD is now at ${targetHash} ${next.commits[targetHash]?.message.split("\n")[0] ?? ""}`,
        "warning",
      ),
    ],
    exitCode: 0,
    events: [{ type: "head-moved", from: prevHash, to: targetHash }],
  };
}

export function runMerge(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const abort = getFlagBool(parsed, "abort");
  const cont = getFlagBool(parsed, "continue");
  const noFf = getFlagBool(parsed, "no-ff");
  const ffOnly = getFlagBool(parsed, "ff-only");
  const squash = getFlagBool(parsed, "squash");
  const noCommit = getFlagBool(parsed, "no-commit");
  const customMsg = getFlagString(parsed, "message");
  const strategyOpt = getFlagString(parsed, "strategy-option");
  const strategy = getFlagString(parsed, "strategy");
  const allowUnrelated = getFlagBool(parsed, "allow-unrelated-histories");

  if (abort) {
    if (state.operation.type !== "merging") {
      return err(state, "fatal: There is no merge to abort (MERGE_HEAD missing).");
    }
    const next = cloneRepoState(state);
    const headHash = getHeadCommitHash(next);
    next.operation = { type: "idle" };
    next.mergeHead = null;
    if (headHash) {
      applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
    }
    return {
      nextState: next,
      lines: [line("Merge aborted. Working tree restored to HEAD.", "warning")],
      exitCode: 0,
      events: [],
    };
  }

  if (cont) {
    if (state.operation.type !== "merging") {
      return err(state, "fatal: There is no merge in progress (MERGE_HEAD missing).");
    }
    if (hasConflicts(state)) {
      return err(state, `error: Resolve conflicts first: ${getConflictedPaths(state).join(", ")}`);
    }
    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    const headHash = getHeadCommitHash(next);
    const branchName = getHeadBranchName(next);
    const op = next.operation;
    if (op.type !== "merging") return err(state, "fatal: merge state invalid");
    const parents = op.squash
      ? headHash
        ? [headHash]
        : []
      : headHash
        ? [headHash, op.theirsHash]
        : [op.theirsHash];
    const commit = createCommitObject(next, {
      parents,
      tree: treeFromIndex(wt.index),
      message: customMsg ?? op.message,
      testStatus: "pass",
    });
    if (branchName) {
      setBranchTip(next, branchName, commit.hash);
    } else {
      wt.head = { type: "detached", commit: commit.hash };
    }
    next.operation = { type: "idle" };
    next.mergeHead = null;
    recordReflog(next, commit.hash, "commit (merge)", commit.message, branchName);
    return {
      nextState: next,
      lines: [line(`[${branchName ?? "HEAD"} ${commit.hash}] ${commit.message}`, "success")],
      exitCode: 0,
      events: [{ type: "commit-created", hash: commit.hash, parents, branch: branchName }],
    };
  }

  const targetRef = parsed.args[0];
  if (!targetRef) {
    return err(
      state,
      "usage: git merge [--no-ff | --ff-only | --squash] [-X ours|theirs] <branch>",
    );
  }

  const headHash = getHeadCommitHash(state);
  const targetHash = resolveRevision(state, targetRef);
  if (!headHash || !targetHash) {
    return err(state, `merge: ${targetRef} - not something we can merge`);
  }

  if (isAncestor(state, targetHash, headHash)) {
    return {
      nextState: state,
      lines: [line("Already up to date.", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const branchName = getHeadBranchName(next);
  const mergeBase = findMergeBase(next, headHash, targetHash);

  if (!mergeBase && !allowUnrelated) {
    return err(
      state,
      "fatal: refusing to merge unrelated histories",
      "Pass --allow-unrelated-histories if you intentionally want to join two independent roots.",
    );
  }

  const canFastForward = isAncestor(next, headHash, targetHash);

  if (canFastForward && !noFf && !squash && !noCommit) {
    next.origHead = headHash;
    if (branchName) {
      setBranchTip(next, branchName, targetHash);
    } else {
      wt.head = { type: "detached", commit: targetHash };
    }
    applyWorktreeCheckout(next, next.commits[targetHash]?.tree ?? {});
    recordReflog(next, targetHash, "merge", `Fast-forward ${targetRef}`, branchName);
    return {
      nextState: next,
      lines: [
        line(`Updating ${headHash}..${targetHash}`, "muted"),
        line("Fast-forward", "success"),
      ],
      exitCode: 0,
      events: branchName
        ? [{ type: "branch-moved", name: branchName, from: headHash, to: targetHash }]
        : [{ type: "head-moved", from: headHash, to: targetHash }],
    };
  }

  if (ffOnly && !canFastForward) {
    return err(
      state,
      "fatal: Not possible to fast-forward, aborting.",
      "Branches have diverged. Remove --ff-only to create a merge commit, or use 'git rebase' for linear history.",
    );
  }

  const oursTree = next.commits[headHash]?.tree ?? {};
  const theirsTree = next.commits[targetHash]?.tree ?? {};
  const baseTree = mergeBase ? (next.commits[mergeBase]?.tree ?? {}) : {};
  const validOpt = strategyOpt === "ours" || strategyOpt === "theirs" ? strategyOpt : undefined;

  let mergeOut: TreeMergeOutput;
  if (strategy === "ours") {
    mergeOut = { conflictedPaths: [], rerereReplayed: [], mergedTree: cloneStringRecord(oursTree) };
    applyWorktreeCheckout(next, oursTree);
  } else {
    mergeOut = applyThreeWayTreeMerge(
      next,
      baseTree,
      oursTree,
      theirsTree,
      "HEAD",
      targetRef,
      validOpt,
    );
  }

  const mergeMessage = customMsg ?? `Merge branch '${targetRef}' into ${branchName ?? "HEAD"}`;
  next.origHead = headHash;

  if (mergeOut.conflictedPaths.length > 0) {
    next.mergeHead = targetHash;
    next.operation = {
      type: "merging",
      theirsHash: targetHash,
      theirsLabel: targetRef,
      squash,
      noCommit,
      message: mergeMessage,
    };

    const out: TerminalLine[] = [];
    const events: GraphAnimationEvent[] = [
      { type: "conflict-triggered", paths: mergeOut.conflictedPaths },
    ];
    for (const p of mergeOut.conflictedPaths) {
      out.push(line(`CONFLICT (content): Merge conflict in ${p}`, "error"));
    }
    for (const p of mergeOut.rerereReplayed) {
      out.push(line(`Resolved '${p}' using previous resolution.`, "accent"));
      events.push({ type: "rerere-replayed", path: p });
    }
    out.push(
      line(
        "Automatic merge failed; fix conflicts and then commit the result (or run 'git merge --abort').",
        "warning",
      ),
    );
    return {
      nextState: next,
      lines: out,
      exitCode: 1,
      events,
      coachTip:
        mergeOut.rerereReplayed.length === mergeOut.conflictedPaths.length
          ? "rerere replayed your recorded fix into the working tree! Stage with 'git add' and finish with 'git commit'."
          : "Open the Conflict Resolver or run 'resolve <file> --ours|--theirs|--both', then 'git add <file>' and 'git commit'.",
      ...(mergeOut.rerereReplayed.length < mergeOut.conflictedPaths.length
        ? { uiAction: { type: "open-conflict-resolver", paths: mergeOut.conflictedPaths } }
        : {}),
    };
  }

  if (squash || noCommit) {
    return {
      nextState: next,
      lines: [
        line(
          squash
            ? `Squash commit -- not updating HEAD. Automatic merge went well; stopped before committing as requested.`
            : "Automatic merge went well; stopped before committing as requested.",
          "success",
        ),
      ],
      exitCode: 0,
      events: [],
    };
  }

  const parents = [headHash, targetHash];
  const commit = createCommitObject(next, {
    parents,
    tree: treeFromIndex(wt.index),
    message: mergeMessage,
    testStatus: "pass",
  });
  if (branchName) {
    setBranchTip(next, branchName, commit.hash);
  } else {
    wt.head = { type: "detached", commit: commit.hash };
  }
  recordReflog(next, commit.hash, "merge", mergeMessage, branchName);
  return {
    nextState: next,
    lines: [
      line(`Merge made by the '${strategy ?? "ort"}' strategy.`, "success"),
      line(`[${branchName ?? "HEAD"} ${commit.hash}] ${mergeMessage}`, "success"),
    ],
    exitCode: 0,
    events: [{ type: "commit-created", hash: commit.hash, parents, branch: branchName }],
  };
}

export function runTag(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const annotate = getFlagBool(parsed, "annotate");
  const message = getFlagString(parsed, "message");
  const del = getFlagBool(parsed, "delete");
  const force = getFlagBool(parsed, "force");
  const listFlag = getFlagBool(parsed, "list");
  const showLines = getFlagBool(parsed, "lines");
  const pointsAt = getFlagString(parsed, "points-at");
  const containsRev = getFlagString(parsed, "contains");

  if (del) {
    const name = parsed.args[0];
    if (!name || !state.tags[name]) {
      return err(state, `error: tag '${name ?? ""}' not found.`);
    }
    const next = cloneRepoState(state);
    const oldTarget = next.tags[name]?.target ?? "";
    delete next.tags[name];
    return {
      nextState: next,
      lines: [line(`Deleted tag '${name}' (was ${oldTarget})`, "muted")],
      exitCode: 0,
      events: [],
    };
  }

  if (parsed.args.length === 0 || listFlag || pointsAt || containsRev) {
    const pointsAtHash = pointsAt ? resolveRevision(state, pointsAt) : null;
    const containsHash = containsRev ? resolveRevision(state, containsRev) : null;
    const pattern = getFlagString(parsed, "list") ?? parsed.args[0];
    const out: TerminalLine[] = [];
    for (const name of Object.keys(state.tags).sort()) {
      const tag = state.tags[name];
      if (!tag) continue;
      if (pattern && !name.includes(pattern.replaceAll("*", ""))) continue;
      if (pointsAtHash && tag.target !== pointsAtHash) continue;
      if (containsHash && !isAncestor(state, containsHash, tag.target)) continue;
      out.push(
        line(showLines && tag.message ? `${name.padEnd(18)} ${tag.message}` : name, "accent"),
      );
    }
    return { nextState: state, lines: out, exitCode: 0, events: [] };
  }

  const tagName = parsed.args[0] ?? "";
  if (!isValidBranchName(tagName)) {
    return err(state, `fatal: '${tagName}' is not a valid tag name.`);
  }
  if (state.tags[tagName] && !force) {
    return err(state, `fatal: tag '${tagName}' already exists`);
  }
  const targetRef = parsed.args[1] ?? "HEAD";
  const targetHash = resolveRevision(state, targetRef);
  if (!targetHash) {
    return err(state, `fatal: Failed to resolve '${targetRef}' as a valid ref.`);
  }

  const next = cloneRepoState(state);
  const isAnnotated = annotate || message !== undefined;
  next.tags[tagName] = {
    name: tagName,
    target: targetHash,
    annotated: isAnnotated,
    ...(message !== undefined ? { message } : {}),
    ...(isAnnotated ? { tagger: `${next.config["user.name"] ?? "Intern #4091"}` } : {}),
  };
  return {
    nextState: next,
    lines: [
      line(
        `Created ${isAnnotated ? "annotated " : ""}tag '${tagName}' at ${targetHash}`,
        "success",
      ),
    ],
    exitCode: 0,
    events: [],
  };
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
    } else {
      const h = resolveRevision(state, arg);
      if (!h) return null;
      hashes.push(h);
    }
  }
  return hashes;
}

export function runCherryPick(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const abort = getFlagBool(parsed, "abort");
  const cont = getFlagBool(parsed, "continue");
  const skip = getFlagBool(parsed, "skip");
  const noCommit = getFlagBool(parsed, "no-commit");
  const recordOrigin = getFlagBool(parsed, "record-origin");
  const mainlineRaw = getFlagString(parsed, "mainline");
  const strategyOpt = getFlagString(parsed, "strategy-option");
  const validOpt = strategyOpt === "ours" || strategyOpt === "theirs" ? strategyOpt : undefined;

  if (abort) {
    if (state.operation.type !== "cherry-picking") {
      return err(state, "error: no cherry-pick in progress");
    }
    const next = cloneRepoState(state);
    const headHash = getHeadCommitHash(next);
    next.operation = { type: "idle" };
    next.cherryPickHead = null;
    if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
    return {
      nextState: next,
      lines: [line("Cherry-pick aborted.", "warning")],
      exitCode: 0,
      events: [],
    };
  }

  if (skip) {
    if (state.operation.type !== "cherry-picking") {
      return err(state, "error: no cherry-pick in progress");
    }
    const next = cloneRepoState(state);
    const op = next.operation;
    if (op.type !== "cherry-picking") return err(state, "error: invalid cherry-pick state");
    const headHash = getHeadCommitHash(next);
    if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
    return executeCherryPickQueue(next, op.queue, {
      noCommit: op.noCommit,
      recordOrigin: op.recordOrigin,
      ...(op.mainlineParent ? { mainlineParent: op.mainlineParent } : {}),
      ...(op.strategyOption ? { strategyOption: op.strategyOption } : {}),
    });
  }

  if (cont) {
    if (state.operation.type !== "cherry-picking") {
      return err(state, "error: no cherry-pick in progress");
    }
    if (hasConflicts(state)) {
      return err(state, `error: Resolve conflicts first: ${getConflictedPaths(state).join(", ")}`);
    }
    const next = cloneRepoState(state);
    const op = next.operation;
    if (op.type !== "cherry-picking") return err(state, "error: invalid state");
    const wt = getActiveWorktree(next);
    const headHash = getHeadCommitHash(next);
    const branchName = getHeadBranchName(next);
    const picked = next.commits[op.currentHash];
    if (!picked) return err(state, "fatal: missing cherry-pick commit");

    const msg = op.recordOrigin
      ? `${picked.message}\n(cherry picked from commit ${picked.hash})`
      : picked.message;
    const events: GraphAnimationEvent[] = [];
    const lines: TerminalLine[] = [];

    if (!op.noCommit) {
      const commit = createCommitObject(next, {
        parents: headHash ? [headHash] : [],
        tree: treeFromIndex(wt.index),
        message: msg,
        testStatus: picked.testStatus ?? "pass",
      });
      if (branchName) setBranchTip(next, branchName, commit.hash);
      else wt.head = { type: "detached", commit: commit.hash };
      recordReflog(
        next,
        commit.hash,
        "cherry-pick",
        commit.message.split("\n")[0] ?? "",
        branchName,
      );
      events.push({
        type: "commit-created",
        hash: commit.hash,
        parents: commit.parents,
        branch: branchName,
      });
      lines.push(
        line(
          `[${branchName ?? "HEAD"} ${commit.hash}] ${commit.message.split("\n")[0] ?? ""}`,
          "success",
        ),
      );
    }

    const rest = executeCherryPickQueue(next, op.queue, {
      noCommit: op.noCommit,
      recordOrigin: op.recordOrigin,
      ...(op.mainlineParent ? { mainlineParent: op.mainlineParent } : {}),
      ...(op.strategyOption ? { strategyOption: op.strategyOption } : {}),
    });
    return {
      ...rest,
      lines: [...lines, ...rest.lines],
      events: [...events, ...rest.events],
    };
  }

  if (parsed.args.length === 0) {
    return err(state, "usage: git cherry-pick [-n] [-x] [-m <parent>] <commit>...");
  }

  const commits = expandCommitArgs(state, parsed.args);
  if (!commits || commits.length === 0) {
    return err(state, `fatal: bad revision '${parsed.args[0]}'`);
  }

  const mainlineParent = mainlineRaw ? Number.parseInt(mainlineRaw, 10) : undefined;
  const next = cloneRepoState(state);
  return executeCherryPickQueue(next, commits, {
    noCommit,
    recordOrigin,
    ...(mainlineParent && !Number.isNaN(mainlineParent) ? { mainlineParent } : {}),
    ...(validOpt ? { strategyOption: validOpt } : {}),
  });
}

function executeCherryPickQueue(
  state: RepoState,
  queue: string[],
  opts: {
    noCommit: boolean;
    recordOrigin: boolean;
    mainlineParent?: number;
    strategyOption?: "ours" | "theirs";
  },
): ExecutionResult {
  const remaining = [...queue];
  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];

  while (remaining.length > 0) {
    const pickHash = remaining.shift();
    if (!pickHash) break;
    const pickCommit = state.commits[pickHash];
    if (!pickCommit) return err(state, `fatal: bad commit ${pickHash}`);

    if (pickCommit.parents.length > 1 && !opts.mainlineParent) {
      return err(
        state,
        `error: commit ${pickHash} is a merge but no -m option was given.`,
        "Specify -m 1 to cherry-pick changes relative to the merge commit's first parent.",
      );
    }

    const parentIndex = (opts.mainlineParent ?? 1) - 1;
    const parentHash = pickCommit.parents[parentIndex];
    const baseTree = parentHash ? (state.commits[parentHash]?.tree ?? {}) : {};
    const wt = getActiveWorktree(state);
    const oursTree = treeFromIndex(wt.index);
    const headHash = getHeadCommitHash(state);
    const branchName = getHeadBranchName(state);

    const merged = applyThreeWayTreeMerge(
      state,
      baseTree,
      oursTree,
      pickCommit.tree,
      "HEAD",
      `${pickHash} (${pickCommit.message.split("\n")[0] ?? ""})`,
      opts.strategyOption,
    );

    if (merged.conflictedPaths.length > 0) {
      state.cherryPickHead = pickHash;
      state.operation = {
        type: "cherry-picking",
        queue: remaining,
        currentHash: pickHash,
        noCommit: opts.noCommit,
        recordOrigin: opts.recordOrigin,
        ...(opts.mainlineParent ? { mainlineParent: opts.mainlineParent } : {}),
        ...(opts.strategyOption ? { strategyOption: opts.strategyOption } : {}),
      };
      for (const p of merged.conflictedPaths) {
        out.push(line(`CONFLICT (content): Merge conflict in ${p}`, "error"));
      }
      out.push(
        line(
          "Resolve conflicts, stage with 'git add', then run 'git cherry-pick --continue'.",
          "warning",
        ),
      );
      events.push({ type: "conflict-triggered", paths: merged.conflictedPaths });
      return {
        nextState: state,
        lines: out,
        exitCode: 1,
        events,
        uiAction: { type: "open-conflict-resolver", paths: merged.conflictedPaths },
      };
    }

    if (!opts.noCommit) {
      const msg = opts.recordOrigin
        ? `${pickCommit.message}\n(cherry picked from commit ${pickCommit.hash})`
        : pickCommit.message;
      const newCommit = createCommitObject(state, {
        parents: headHash ? [headHash] : [],
        tree: treeFromIndex(wt.index),
        message: msg,
        testStatus: pickCommit.testStatus ?? "pass",
      });
      if (branchName) setBranchTip(state, branchName, newCommit.hash);
      else wt.head = { type: "detached", commit: newCommit.hash };
      recordReflog(
        state,
        newCommit.hash,
        "cherry-pick",
        newCommit.message.split("\n")[0] ?? "",
        branchName,
      );
      events.push({
        type: "commit-created",
        hash: newCommit.hash,
        parents: newCommit.parents,
        branch: branchName,
      });
      out.push(
        line(
          `[${branchName ?? "HEAD"} ${newCommit.hash}] ${newCommit.message.split("\n")[0] ?? ""}`,
          "success",
        ),
      );
    } else {
      out.push(
        line(
          `Applied changes from ${pickHash} to working tree and index (--no-commit).`,
          "success",
        ),
      );
    }
  }

  state.operation = { type: "idle" };
  state.cherryPickHead = null;
  return { nextState: state, lines: out, exitCode: 0, events };
}

export function runRevert(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const abort = getFlagBool(parsed, "abort");
  const cont = getFlagBool(parsed, "continue");
  const skip = getFlagBool(parsed, "skip");
  const noCommit = getFlagBool(parsed, "no-commit");
  const mainlineRaw = getFlagString(parsed, "mainline");

  if (abort) {
    if (state.operation.type !== "reverting") {
      return err(state, "error: no revert in progress");
    }
    const next = cloneRepoState(state);
    const headHash = getHeadCommitHash(next);
    next.operation = { type: "idle" };
    if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
    return {
      nextState: next,
      lines: [line("Revert aborted.", "warning")],
      exitCode: 0,
      events: [],
    };
  }

  if (skip) {
    if (state.operation.type !== "reverting") {
      return err(state, "error: no revert in progress");
    }
    const next = cloneRepoState(state);
    const op = next.operation;
    if (op.type !== "reverting") return err(state, "error: invalid revert state");
    const headHash = getHeadCommitHash(next);
    if (headHash) applyWorktreeCheckout(next, next.commits[headHash]?.tree ?? {});
    return executeRevertQueue(next, op.queue, {
      noCommit: op.noCommit,
      ...(op.mainlineParent ? { mainlineParent: op.mainlineParent } : {}),
    });
  }

  if (cont) {
    if (state.operation.type !== "reverting") {
      return err(state, "error: no revert in progress");
    }
    if (hasConflicts(state)) {
      return err(state, `error: Resolve conflicts first: ${getConflictedPaths(state).join(", ")}`);
    }
    const next = cloneRepoState(state);
    const op = next.operation;
    if (op.type !== "reverting") return err(state, "error: invalid revert state");
    const wt = getActiveWorktree(next);
    const headHash = getHeadCommitHash(next);
    const branchName = getHeadBranchName(next);
    const targetCommit = next.commits[op.currentHash];
    const msg = `Revert "${targetCommit?.message.split("\n")[0] ?? op.currentHash}"`;
    const events: GraphAnimationEvent[] = [];
    const lines: TerminalLine[] = [];

    if (!op.noCommit) {
      const commit = createCommitObject(next, {
        parents: headHash ? [headHash] : [],
        tree: treeFromIndex(wt.index),
        message: msg,
        testStatus: "pass",
      });
      if (branchName) setBranchTip(next, branchName, commit.hash);
      else wt.head = { type: "detached", commit: commit.hash };
      recordReflog(next, commit.hash, "revert", msg, branchName);
      events.push({
        type: "commit-created",
        hash: commit.hash,
        parents: commit.parents,
        branch: branchName,
      });
      lines.push(line(`[${branchName ?? "HEAD"} ${commit.hash}] ${msg}`, "success"));
    }

    const rest = executeRevertQueue(next, op.queue, {
      noCommit: op.noCommit,
      ...(op.mainlineParent ? { mainlineParent: op.mainlineParent } : {}),
    });
    return {
      ...rest,
      lines: [...lines, ...rest.lines],
      events: [...events, ...rest.events],
    };
  }

  if (parsed.args.length === 0) {
    return err(state, "usage: git revert [-n] [-m <parent>] <commit>...");
  }

  const commits = expandCommitArgs(state, parsed.args);
  if (!commits || commits.length === 0) {
    return err(state, `fatal: bad revision '${parsed.args[0]}'`);
  }

  const mainlineParent = mainlineRaw ? Number.parseInt(mainlineRaw, 10) : undefined;
  const next = cloneRepoState(state);
  return executeRevertQueue(next, commits.reverse(), {
    noCommit,
    ...(mainlineParent && !Number.isNaN(mainlineParent) ? { mainlineParent } : {}),
  });
}

function executeRevertQueue(
  state: RepoState,
  queue: string[],
  opts: { noCommit: boolean; mainlineParent?: number },
): ExecutionResult {
  const remaining = [...queue];
  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];

  while (remaining.length > 0) {
    const revHash = remaining.shift();
    if (!revHash) break;
    const revCommit = state.commits[revHash];
    if (!revCommit) return err(state, `fatal: bad commit ${revHash}`);

    if (revCommit.parents.length > 1 && !opts.mainlineParent) {
      return err(
        state,
        `error: commit ${revHash} is a merge but no -m option was given.`,
        "Reverting a merge commit requires '-m 1' so Git knows which parent is the mainline trunk.",
      );
    }

    const parentIndex = (opts.mainlineParent ?? 1) - 1;
    const parentHash = revCommit.parents[parentIndex];
    const parentTree = parentHash ? (state.commits[parentHash]?.tree ?? {}) : {};
    const wt = getActiveWorktree(state);
    const oursTree = treeFromIndex(wt.index);
    const headHash = getHeadCommitHash(state);
    const branchName = getHeadBranchName(state);

    const merged = applyThreeWayTreeMerge(
      state,
      revCommit.tree,
      oursTree,
      parentTree,
      "HEAD",
      `parent of ${revHash}`,
    );

    if (merged.conflictedPaths.length > 0) {
      state.operation = {
        type: "reverting",
        queue: remaining,
        currentHash: revHash,
        noCommit: opts.noCommit,
        ...(opts.mainlineParent ? { mainlineParent: opts.mainlineParent } : {}),
      };
      for (const p of merged.conflictedPaths) {
        out.push(line(`CONFLICT (content): Merge conflict in ${p}`, "error"));
      }
      out.push(
        line(
          "Resolve conflicts, stage with 'git add', then run 'git revert --continue'.",
          "warning",
        ),
      );
      events.push({ type: "conflict-triggered", paths: merged.conflictedPaths });
      return {
        nextState: state,
        lines: out,
        exitCode: 1,
        events,
        uiAction: { type: "open-conflict-resolver", paths: merged.conflictedPaths },
      };
    }

    if (!opts.noCommit) {
      const msg = `Revert "${revCommit.message.split("\n")[0] ?? revHash}"\n\nThis reverts commit ${revHash}.`;
      const newCommit = createCommitObject(state, {
        parents: headHash ? [headHash] : [],
        tree: treeFromIndex(wt.index),
        message: msg,
        testStatus: "pass",
      });
      if (branchName) setBranchTip(state, branchName, newCommit.hash);
      else wt.head = { type: "detached", commit: newCommit.hash };
      recordReflog(state, newCommit.hash, "revert", msg.split("\n")[0] ?? "", branchName);
      events.push({
        type: "commit-created",
        hash: newCommit.hash,
        parents: newCommit.parents,
        branch: branchName,
      });
      out.push(
        line(`[${branchName ?? "HEAD"} ${newCommit.hash}] ${msg.split("\n")[0] ?? ""}`, "success"),
      );
    } else {
      out.push(
        line(`Applied inverse of ${revHash} to working tree and index (--no-commit).`, "success"),
      );
    }
  }

  state.operation = { type: "idle" };
  return { nextState: state, lines: out, exitCode: 0, events };
}
