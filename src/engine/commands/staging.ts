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

function recordRerereIfEnabled(state: RepoState, path: string, resolvedContent: string): void {
  if (state.config["rerere.enabled"] !== "true") return;
  const wt = getActiveWorktree(state);
  const idxEntry = wt.index[path];
  if (idxEntry?.mode !== "conflict") return;
  const fingerprint = computeConflictFingerprint(idxEntry.base, idxEntry.ours, idxEntry.theirs);
  const existing = state.rerere[fingerprint];
  state.rerere[fingerprint] = {
    fingerprint,
    path,
    preimage: existing?.preimage ?? wt.workingTree[path] ?? "",
    postimage: resolvedContent,
    resolved: true,
  };
}

export function runAdd(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const allFlag = getFlagBool(parsed, "all");
  const updateFlag = getFlagBool(parsed, "update");
  const patchFlag = getFlagBool(parsed, "patch");
  const dryRun = getFlagBool(parsed, "dry-run");
  const force = getFlagBool(parsed, "force");
  const intentToAdd = getFlagBool(parsed, "intent-to-add");
  const targets = [...parsed.args, ...parsed.pathspecs];

  if (patchFlag) {
    const wt = getActiveWorktree(state);
    const candidatePath =
      targets[0] && targets[0] !== "."
        ? safePath(targets[0])
        : (computeWorkingStatus(state).find((s) => !s.conflicted && s.unstaged === "M")?.path ??
          null);
    if (!candidatePath) {
      return {
        nextState: state,
        lines: [line("No modified files with unstaged hunks to patch-stage.", "muted")],
        exitCode: 0,
        events: [],
      };
    }
    const idxEntry = wt.index[candidatePath];
    const baseContent = idxEntry?.mode === "normal" ? idxEntry.content : "";
    const workContent = wt.workingTree[candidatePath];
    if (workContent === undefined) {
      return err(state, `fatal: pathspec '${candidatePath}' did not match any files`);
    }
    const hunks = buildDiffHunks(baseContent, workContent, 2);
    if (hunks.length === 0) {
      return {
        nextState: state,
        lines: [line(`No unstaged hunks in '${candidatePath}'.`, "muted")],
        exitCode: 0,
        events: [],
      };
    }
    return {
      nextState: state,
      lines: [
        line(
          `Interactive patch staging opened for '${candidatePath}' (${hunks.length} hunks).`,
          "accent",
        ),
      ],
      exitCode: 0,
      events: [],
      uiAction: { type: "open-patch-stager", path: candidatePath, hunks },
    };
  }

  if (!allFlag && !updateFlag && targets.length === 0) {
    return err(
      state,
      "Nothing specified, nothing added.",
      "Specify a file path, '.', '-A', '-u', or '-p' for hunk-by-hunk staging.",
    );
  }

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const events: GraphAnimationEvent[] = [];
  const out: TerminalLine[] = [];

  const allPaths = new Set<string>([...Object.keys(wt.workingTree), ...Object.keys(wt.index)]);
  let matchedAny = false;

  for (const path of [...allPaths].sort()) {
    const matches =
      allFlag || updateFlag
        ? targets.length === 0 || matchesPathspec(path, targets)
        : matchesPathspec(path, targets);
    if (!matches) continue;

    const inWork = wt.workingTree[path];
    const inIndex = wt.index[path];

    if (updateFlag && inIndex === undefined) {
      continue;
    }

    if (
      inWork !== undefined &&
      inIndex === undefined &&
      isIgnoredPath(path, next.gitignore) &&
      !force
    ) {
      if (targets.includes(path)) {
        return err(
          state,
          `The following paths are ignored by one of your .gitignore files:\n${path}\nhint: Use -f if you really want to add them.`,
          "Pass -f (--force) to intentionally stage a .gitignore-matched file.",
        );
      }
      continue;
    }

    matchedAny = true;

    if (inWork === undefined) {
      if (inIndex !== undefined) {
        if (dryRun) {
          out.push(line(`remove '${path}'`, "muted"));
        } else {
          delete wt.index[path];
        }
      }
      continue;
    }

    if (inIndex?.mode === "conflict") {
      if (inWork.includes("<<<<<<<") || inWork.includes("=======") || inWork.includes(">>>>>>>")) {
        return err(
          state,
          `error: '${path}' still contains unresolved conflict markers`,
          "Resolve the conflict markers first (use the Conflict Resolver or 'resolve <file> --ours|--theirs|--both'), then run 'git add'.",
        );
      }
      if (!dryRun) {
        recordRerereIfEnabled(next, path, inWork);
        wt.index[path] = { mode: "normal", content: inWork };
        events.push({ type: "conflict-resolved", path });
        if (next.config["rerere.enabled"] === "true") {
          out.push(line(`Recorded resolution for '${path}'.`, "accent"));
        }
      } else {
        out.push(line(`add '${path}'`, "muted"));
      }
      continue;
    }

    if (dryRun) {
      out.push(line(`add '${path}'`, "muted"));
    } else if (intentToAdd && inIndex === undefined) {
      wt.index[path] = { mode: "normal", content: "" };
    } else {
      wt.index[path] = { mode: "normal", content: inWork };
    }
  }

  if (!matchedAny && targets.length > 0 && !allFlag && !updateFlag) {
    return err(state, `fatal: pathspec '${targets[0]}' did not match any files`);
  }

  return {
    nextState: dryRun ? state : next,
    lines: out,
    exitCode: 0,
    events: dryRun ? [] : events,
  };
}

export function applyPatchHunkSelection(
  state: RepoState,
  path: string,
  selectedHunkIds: string[],
): ExecutionResult {
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const idxEntry = wt.index[path];
  const baseContent = idxEntry?.mode === "normal" ? idxEntry.content : "";
  const workContent = wt.workingTree[path];
  if (workContent === undefined) {
    return err(state, `fatal: path '${path}' not found in working tree`);
  }
  const stagedContent = applySelectedHunks(baseContent, workContent, new Set(selectedHunkIds));
  wt.index[path] = { mode: "normal", content: stagedContent };
  return {
    nextState: next,
    lines: [
      line(
        `Staged ${selectedHunkIds.length} hunk(s) of '${path}'. Unselected changes remain in the working tree.`,
        "success",
      ),
    ],
    exitCode: 0,
    events: [],
  };
}

export function runCommit(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (hasConflicts(state)) {
    const conflicts = getConflictedPaths(state).join(", ");
    return err(
      state,
      `error: Committing is not possible because you have unmerged files: ${conflicts}`,
      "Resolve each conflicted file and stage it with 'git add' before committing.",
    );
  }

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const branchName = getHeadBranchName(next);
  const headHash = getHeadCommitHash(next);

  const stageAll = getFlagBool(parsed, "all");
  const amend = getFlagBool(parsed, "amend");
  const noEdit = getFlagBool(parsed, "no-edit");
  const allowEmpty = getFlagBool(parsed, "allow-empty");
  const signoff = getFlagBool(parsed, "signoff");
  const dryRun = getFlagBool(parsed, "dry-run");
  const noVerify = getFlagBool(parsed, "no-verify");
  const fixupTarget = getFlagString(parsed, "fixup");
  const squashTarget = getFlagString(parsed, "squash");
  const authorOverride = getFlagString(parsed, "author");
  let message = getFlagString(parsed, "message");

  if (branchName && next.protectedBranches.includes(branchName) && !amend && !noVerify) {
    return err(
      state,
      `PROVIDENCE-GATE: Direct commits to protected branch '${branchName}' are blocked by Corporate Alignment Policy 4.2.`,
      "Create and switch to a feature branch first with 'git switch -c <branch-name>'.",
    );
  }

  if (stageAll) {
    for (const path of Object.keys(wt.index)) {
      const workContent = wt.workingTree[path];
      if (workContent === undefined) {
        delete wt.index[path];
      } else {
        wt.index[path] = { mode: "normal", content: workContent };
      }
    }
  }

  if (fixupTarget) {
    const targetHash = resolveRevision(next, fixupTarget);
    const targetCommit = targetHash ? next.commits[targetHash] : undefined;
    if (!targetCommit) {
      return err(state, `fatal: could not lookup commit '${fixupTarget}' for --fixup`);
    }
    message = `fixup! ${targetCommit.message.split("\n")[0] ?? ""}`;
  } else if (squashTarget) {
    const targetHash = resolveRevision(next, squashTarget);
    const targetCommit = targetHash ? next.commits[targetHash] : undefined;
    if (!targetCommit) {
      return err(state, `fatal: could not lookup commit '${squashTarget}' for --squash`);
    }
    const extra = message ? `\n\n${message}` : "";
    message = `squash! ${targetCommit.message.split("\n")[0] ?? ""}${extra}`;
  }

  if (!message) {
    if (amend && headHash) {
      message = next.commits[headHash]?.message ?? "";
    } else if (next.operation.type === "merging") {
      message = next.operation.message;
    } else if (noEdit && headHash) {
      message = next.commits[headHash]?.message ?? "";
    } else {
      return err(
        state,
        "Aborting commit due to empty commit message.",
        'Pass -m "your message", or use --amend --no-edit to reuse the previous commit message.',
      );
    }
  }

  if (signoff) {
    const signer = `${next.config["user.name"] ?? "Intern #4091"} <${next.config["user.email"] ?? "intern4091@heavig.corp"}>`;
    if (!message.includes(`Signed-off-by: ${signer}`)) {
      message = `${message}\n\nSigned-off-by: ${signer}`;
    }
  }

  if (next.requireSignoff && !message.includes("Signed-off-by:") && !noVerify) {
    return err(
      state,
      "PROVIDENCE-GATE: Missing Signed-off-by trailer required by Heavig Legal Compliance.",
      "Re-run git commit with -s (--signoff) to append your Signed-off-by trailer.",
    );
  }

  const indexTree = treeFromIndex(wt.index);
  const headTree = getHeadTree(next);
  const treeChanged = !treesEqual(headTree, indexTree);

  if (!treeChanged && !allowEmpty && !amend && next.operation.type !== "merging") {
    return err(
      state,
      "nothing to commit (use 'git add' to stage changes, or '--allow-empty')",
      "Stage modified or new files with 'git add <file>' first, or check 'git status -sb'.",
    );
  }

  if (dryRun) {
    return {
      nextState: state,
      lines: [
        line(
          `Dry run: would commit '${message.split("\n")[0]}' on ${branchName ?? "HEAD"}`,
          "muted",
        ),
      ],
      exitCode: 0,
      events: [],
    };
  }

  let parents: string[];
  if (amend && headHash) {
    const oldCommit = next.commits[headHash];
    parents = oldCommit ? [...oldCommit.parents] : [];
  } else if (next.operation.type === "merging" && !next.operation.squash) {
    parents = headHash ? [headHash, next.operation.theirsHash] : [next.operation.theirsHash];
  } else {
    parents = headHash ? [headHash] : [];
  }

  const authorName = authorOverride ?? next.config["user.name"] ?? "Intern #4091";
  const commit = createCommitObject(next, {
    parents,
    tree: indexTree,
    message,
    author: authorName,
    testStatus: "pass",
  });

  if (branchName) {
    setBranchTip(next, branchName, commit.hash);
  } else {
    wt.head = { type: "detached", commit: commit.hash };
  }

  if (next.operation.type === "merging") {
    next.operation = { type: "idle" };
    next.mergeHead = null;
  }

  recordReflog(
    next,
    commit.hash,
    amend ? "commit (amend)" : "commit",
    commit.message.split("\n")[0] ?? "",
    branchName,
  );

  const label = branchName ?? "detached HEAD";
  return {
    nextState: next,
    lines: [line(`[${label} ${commit.hash}] ${commit.message.split("\n")[0] ?? ""}`, "success")],
    exitCode: 0,
    events: [{ type: "commit-created", hash: commit.hash, parents, branch: branchName }],
  };
}

export function treesEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function runRm(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const cached = getFlagBool(parsed, "cached");
  const dryRun = getFlagBool(parsed, "dry-run");
  const targets = [...parsed.args, ...parsed.pathspecs];
  if (targets.length === 0) {
    return err(state, "usage: git rm [--cached] [-f] [-r] [-n] <file>...");
  }

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const matched: string[] = [];

  for (const path of Object.keys(wt.index).sort()) {
    if (!matchesPathspec(path, targets)) continue;
    matched.push(path);
    if (!dryRun) {
      delete wt.index[path];
      if (!cached) {
        delete wt.workingTree[path];
      }
    }
  }

  if (matched.length === 0) {
    return err(state, `fatal: pathspec '${targets[0]}' did not match any tracked files`);
  }

  return {
    nextState: dryRun ? state : next,
    lines: matched.map((p) => line(`rm '${p}'`, "muted")),
    exitCode: 0,
    events: [],
  };
}

export function runMv(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const force = getFlagBool(parsed, "force");
  const dryRun = getFlagBool(parsed, "dry-run");
  if (parsed.args.length < 2) {
    return err(state, "usage: git mv [-f] [-n] <source> <destination>");
  }
  const src = safePath(parsed.args[0] ?? "");
  const dst = safePath(parsed.args[1] ?? "");
  if (!src || !dst) {
    return err(state, "fatal: invalid source or destination path");
  }

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const content = wt.workingTree[src];
  if (content === undefined || wt.index[src] === undefined) {
    return err(state, `fatal: bad source, source=${src}, destination=${dst}`);
  }
  if (wt.workingTree[dst] !== undefined && !force) {
    return err(state, `fatal: destination exists, source=${src}, destination=${dst}`);
  }
  if (!dryRun) {
    delete wt.workingTree[src];
    delete wt.index[src];
    wt.workingTree[dst] = content;
    wt.index[dst] = { mode: "normal", content };
  }
  return {
    nextState: dryRun ? state : next,
    lines: [line(`Renaming ${src} to ${dst}`, "muted")],
    exitCode: 0,
    events: [],
  };
}

export function runRestore(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const staged = getFlagBool(parsed, "staged");
  const worktree = getFlagBool(parsed, "worktree") || !staged;
  const sourceRef = getFlagString(parsed, "source");
  const ours = getFlagBool(parsed, "ours");
  const theirs = getFlagBool(parsed, "theirs");
  const targets = [...parsed.args, ...parsed.pathspecs];

  if (targets.length === 0) {
    return err(state, "fatal: you must specify path(s) to restore");
  }

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);

  let sourceTree: Record<string, string> | null = null;
  if (sourceRef) {
    const hash = resolveRevision(next, sourceRef);
    if (!hash) {
      return err(state, `fatal: could not resolve ${sourceRef}`);
    }
    sourceTree = next.commits[hash]?.tree ?? {};
  }

  const candidatePaths = new Set<string>([
    ...Object.keys(wt.workingTree),
    ...Object.keys(wt.index),
    ...Object.keys(sourceTree ?? getHeadTree(next)),
  ]);

  let restored = 0;
  for (const path of [...candidatePaths].sort()) {
    if (!matchesPathspec(path, targets)) continue;
    const idxEntry = wt.index[path];

    if ((ours || theirs) && idxEntry?.mode === "conflict") {
      const chosen = ours ? idxEntry.ours : idxEntry.theirs;
      if (chosen !== null) {
        wt.workingTree[path] = chosen;
      } else {
        delete wt.workingTree[path];
      }
      restored++;
      continue;
    }

    if (staged) {
      const src = sourceTree ?? getHeadTree(next);
      const val = src[path];
      if (val === undefined) {
        delete wt.index[path];
      } else {
        wt.index[path] = { mode: "normal", content: val };
      }
      restored++;
    }

    if (worktree) {
      const src = sourceTree ?? treeFromIndex(wt.index);
      const val = src[path];
      if (val === undefined) {
        delete wt.workingTree[path];
      } else {
        wt.workingTree[path] = val;
      }
      restored++;
    }
  }

  if (restored === 0) {
    return err(state, `error: pathspec '${targets[0]}' did not match any file(s) known to git`);
  }

  return { nextState: next, lines: [], exitCode: 0, events: [] };
}

export function runClean(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const dryRun = getFlagBool(parsed, "dry-run");
  const force = getFlagBool(parsed, "force");
  const includeIgnored = getFlagBool(parsed, "include-ignored");
  const onlyIgnored = getFlagBool(parsed, "only-ignored");

  if (!dryRun && !force) {
    return err(
      state,
      "fatal: clean.requireForce defaults to true and neither -n nor -f given; refusing to clean",
      "Preview untracked removals with 'git clean -nd', then delete with 'git clean -fd'.",
    );
  }

  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const out: TerminalLine[] = [];

  for (const path of Object.keys(wt.workingTree).sort()) {
    if (wt.index[path] !== undefined) continue;
    const ignored = isIgnoredPath(path, next.gitignore);
    if (onlyIgnored && !ignored) continue;
    if (!includeIgnored && !onlyIgnored && ignored) continue;

    if (dryRun) {
      out.push(line(`Would remove ${path}`, "warning"));
    } else {
      delete wt.workingTree[path];
      out.push(line(`Removing ${path}`, "muted"));
    }
  }

  return {
    nextState: dryRun ? state : next,
    lines: out,
    exitCode: 0,
    events: [],
  };
}

export function runStash(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0] ?? "push";

  if (sub === "list") {
    const out = state.stash.map((entry, idx) =>
      line(`stash@{${idx}}: ${entry.message}`, "default"),
    );
    return { nextState: state, lines: out, exitCode: 0, events: [] };
  }

  if (sub === "show") {
    const entry = state.stash[0];
    if (!entry) return err(state, "No stash entries found.");
    const patch = getFlagBool(parsed, "patch");
    const parentTree = state.commits[entry.parentHash]?.tree ?? {};
    const changed = Object.keys(entry.workingTree).filter(
      (p) => entry.workingTree[p] !== parentTree[p],
    );
    const out: TerminalLine[] = changed.map((p) => line(` ${p}`, patch ? "accent" : "default"));
    return { nextState: state, lines: out, exitCode: 0, events: [] };
  }

  if (sub === "clear") {
    const next = cloneRepoState(state);
    next.stash = [];
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  if (sub === "drop") {
    const next = cloneRepoState(state);
    const idx = parseStashIndex(parsed.args[1]);
    const removed = next.stash.splice(idx, 1)[0];
    if (!removed) return err(state, `error: stash@{${idx}} is not a valid reference`);
    return {
      nextState: next,
      lines: [line(`Dropped stash@{${idx}} (${removed.message})`, "muted")],
      exitCode: 0,
      events: [{ type: "stash-popped", count: next.stash.length }],
    };
  }

  if (sub === "apply" || sub === "pop" || sub === "branch") {
    const next = cloneRepoState(state);
    const idx =
      sub === "branch" ? parseStashIndex(parsed.args[2]) : parseStashIndex(parsed.args[1]);
    const entry = next.stash[idx];
    if (!entry) {
      return err(state, "error: No stash entries found.");
    }
    const wt = getActiveWorktree(next);

    if (sub === "branch") {
      const branchName = parsed.args[1];
      if (!branchName) return err(state, "usage: git stash branch <branchname> [<stash>]");
      setBranchTip(next, branchName, entry.parentHash);
      wt.head = { type: "branch", name: branchName };
    }

    for (const path of Object.keys(entry.workingTree)) {
      const val = entry.workingTree[path];
      if (val !== undefined) wt.workingTree[path] = val;
    }
    for (const path of Object.keys(entry.untracked)) {
      const val = entry.untracked[path];
      if (val !== undefined) wt.workingTree[path] = val;
    }
    for (const path of Object.keys(entry.index)) {
      const idxItem = entry.index[path];
      if (idxItem && idxItem.mode === "normal") {
        const parentTree = next.commits[entry.parentHash]?.tree ?? {};
        if (parentTree[path] !== idxItem.content) {
          wt.index[path] = { ...idxItem };
        }
      }
    }

    const out: TerminalLine[] = [];
    if (sub === "pop" || sub === "branch") {
      next.stash.splice(idx, 1);
      out.push(line(`Dropped stash@{${idx}} (${entry.message})`, "success"));
    } else {
      out.push(line(`Applied stash@{${idx}} (${entry.message})`, "success"));
    }

    return {
      nextState: next,
      lines: out,
      exitCode: 0,
      events: [{ type: "stash-popped", count: next.stash.length }],
    };
  }

  if (sub === "push" || sub === "save") {
    const includeUntracked = getFlagBool(parsed, "include-untracked");
    const includeAll = getFlagBool(parsed, "all");
    const keepIndex = getFlagBool(parsed, "keep-index");
    const customMsg =
      getFlagString(parsed, "message") ?? (sub === "save" ? parsed.args[1] : undefined);

    const statuses = computeWorkingStatus(state);
    const hasTrackedChanges = statuses.some(
      (s) => s.staged !== " " || s.unstaged === "M" || s.unstaged === "D",
    );
    const hasUntracked = statuses.some(
      (s) => s.unstaged === "?" || (includeAll && s.unstaged === "!"),
    );

    if (!hasTrackedChanges && !(hasUntracked && (includeUntracked || includeAll))) {
      return {
        nextState: state,
        lines: [line("No local changes to save", "muted")],
        exitCode: 0,
        events: [],
      };
    }

    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    const headHash = getHeadCommitHash(next) ?? "";
    const headTree = getHeadTree(next);
    const branch = getHeadBranchName(next) ?? "(no branch)";

    const untracked = createSafeRecord<string>();
    const savedWork = createSafeRecord<string>();
    for (const path of Object.keys(wt.workingTree)) {
      const content = wt.workingTree[path];
      if (content === undefined) continue;
      const inIndex = wt.index[path] !== undefined;
      const ignored = isIgnoredPath(path, next.gitignore);
      if (!inIndex) {
        if ((includeUntracked && !ignored) || includeAll) {
          untracked[path] = content;
          delete wt.workingTree[path];
        }
      } else {
        savedWork[path] = content;
      }
    }

    const savedIndex = cloneIndexRecord(wt.index);
    const message = customMsg ? `On ${branch}: ${customMsg}` : `WIP on ${branch}: ${headHash}`;

    next.stash.unshift({
      id: next.counter + 1,
      message,
      branch,
      parentHash: headHash,
      workingTree: savedWork,
      index: savedIndex,
      untracked,
    });
    next.counter += 1;

    if (keepIndex) {
      const stagedTree = treeFromIndex(wt.index);
      for (const path of Object.keys(wt.index)) {
        const val = stagedTree[path];
        if (val !== undefined) wt.workingTree[path] = val;
      }
    } else {
      const remainingUntracked = createSafeRecord<string>();
      for (const path of Object.keys(wt.workingTree)) {
        if (wt.index[path] === undefined) {
          const val = wt.workingTree[path];
          if (val !== undefined) remainingUntracked[path] = val;
        }
      }
      wt.workingTree = { ...cloneStringRecord(headTree), ...remainingUntracked };
      wt.index = buildIndexFromTree(headTree);
    }

    return {
      nextState: next,
      lines: [line(`Saved working directory and index state ${message}`, "success")],
      exitCode: 0,
      events: [{ type: "stash-pushed", count: next.stash.length }],
    };
  }

  return err(state, `error: unknown stash subcommand '${sub}'`);
}

function parseStashIndex(ref?: string): number {
  if (!ref) return 0;
  const match = /stash@\{(\d+)\}/.exec(ref);
  if (match?.[1]) return Number.parseInt(match[1], 10);
  const num = Number.parseInt(ref, 10);
  return Number.isNaN(num) ? 0 : num;
}
