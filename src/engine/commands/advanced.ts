import { assertSafeKey, createSafeRecord, isForbiddenKey } from "../../security/safe-keys";
import { getFlagBool, getFlagString, type ParsedCommand } from "../parser";
import {
  buildIndexFromTree,
  cloneRepoState,
  cloneStringRecord,
  createCommitObject,
  getActiveWorktree,
  getAllReferencedRoots,
  getAncestorsSet,
  getFirstParentChain,
  getHeadBranchName,
  getHeadCommitHash,
  getReachableCommits,
  isValidBranchName,
  recordReflog,
  resolveRevision,
  safePath,
  setBranchTip,
} from "../repo-helpers";
import type {
  BisectState,
  CommitNode,
  ExecutionResult,
  GraphAnimationEvent,
  RepoState,
  TerminalLine,
} from "../types";
import { applyWorktreeCheckout } from "./branching";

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

function recomputeBisectCandidates(state: RepoState, bisect: BisectState): string[] {
  if (!bisect.bad || bisect.good.length === 0) return [];
  const badAncestors = getAncestorsSet(state, bisect.bad);
  const goodAncestors = new Set<string>();
  for (const g of bisect.good) {
    for (const h of getAncestorsSet(state, g)) {
      goodAncestors.add(h);
    }
  }
  const chain = getFirstParentChain(state, null, bisect.bad).filter(
    (h) => badAncestors.has(h) && !goodAncestors.has(h) && !bisect.skipped.includes(h),
  );
  return chain;
}

function advanceBisectStep(
  state: RepoState,
  bisect: BisectState,
): { lines: TerminalLine[]; events: GraphAnimationEvent[] } {
  const candidates = recomputeBisectCandidates(state, bisect);
  bisect.candidates = candidates;
  const lines: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];

  if (!bisect.bad || bisect.good.length === 0) {
    lines.push(
      line(`status: waiting for both ${bisect.termGood} and ${bisect.termBad} commits`, "muted"),
    );
    return { lines, events };
  }

  if (candidates.length === 1) {
    const culprit = candidates[0] ?? bisect.bad;
    const commit = state.commits[culprit];
    bisect.current = culprit;
    const wt = getActiveWorktree(state);
    wt.head = { type: "detached", commit: culprit };
    if (commit) applyWorktreeCheckout(state, commit.tree);
    lines.push(
      line(`${culprit} is the first ${bisect.termBad} commit`, "success"),
      line(`commit ${culprit}`, "accent"),
      line(`Author: ${commit?.author ?? "Unknown"}`, "muted"),
      line(`    ${commit?.message.split("\n")[0] ?? ""}`, "default"),
    );
    events.push({ type: "bisect-step", current: culprit, remaining: 1 });
    return { lines, events };
  }

  const withoutKnownBad = candidates.filter((h) => h !== bisect.bad);
  if (withoutKnownBad.length === 0) {
    const culprit = bisect.bad;
    const commit = state.commits[culprit];
    bisect.current = culprit;
    lines.push(line(`${culprit} is the first ${bisect.termBad} commit`, "success"));
    lines.push(line(`    ${commit?.message.split("\n")[0] ?? ""}`, "default"));
    events.push({ type: "bisect-step", current: culprit, remaining: 1 });
    return { lines, events };
  }

  const midIdx = Math.floor(withoutKnownBad.length / 2);
  const nextPick = withoutKnownBad[midIdx] ?? withoutKnownBad[0] ?? bisect.bad;
  bisect.current = nextPick;
  bisect.stepsTaken += 1;
  const wt = getActiveWorktree(state);
  wt.head = { type: "detached", commit: nextPick };
  const commit = state.commits[nextPick];
  if (commit) applyWorktreeCheckout(state, commit.tree);

  const approxSteps = Math.max(1, Math.ceil(Math.log2(candidates.length)));
  lines.push(
    line(
      `Bisecting: ${candidates.length} revisions left to test after this (roughly ${approxSteps} steps)`,
      "accent",
    ),
    line(`[${nextPick}] ${commit?.message.split("\n")[0] ?? ""}`, "default"),
  );
  events.push({ type: "bisect-step", current: nextPick, remaining: candidates.length });
  return { lines, events };
}

export function runBisect(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0];
  if (!sub) {
    return err(
      state,
      "usage: git bisect (start [<bad> [<good>]] | bad | good | skip | run test | log | visualize | reset)",
    );
  }

  if (sub === "start") {
    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    const termGood = getFlagString(parsed, "term-old") ?? "good";
    const termBad = getFlagString(parsed, "term-new") ?? "bad";
    const bisect: BisectState = {
      active: true,
      good: [],
      bad: null,
      skipped: [],
      candidates: [],
      current: getHeadCommitHash(next),
      origHead: { ...wt.head },
      stepsTaken: 0,
      log: ["git bisect start"],
      termGood,
      termBad,
    };

    const badArg = parsed.args[1];
    const goodArgs = parsed.args.slice(2);
    if (badArg) {
      const badHash = resolveRevision(next, badArg);
      if (!badHash) return err(state, `fatal: Bad rev input: ${badArg}`);
      bisect.bad = badHash;
      bisect.log.push(`git bisect ${termBad} ${badHash}`);
    }
    for (const gArg of goodArgs) {
      const gHash = resolveRevision(next, gArg);
      if (!gHash) return err(state, `fatal: Bad rev input: ${gArg}`);
      bisect.good.push(gHash);
      bisect.log.push(`git bisect ${termGood} ${gHash}`);
    }

    next.bisect = bisect;
    const step = advanceBisectStep(next, bisect);
    return { nextState: next, lines: step.lines, exitCode: 0, events: step.events };
  }

  if (!state.bisect?.active) {
    return err(
      state,
      "You need to start by 'git bisect start'",
      "Begin binary search with 'git bisect start', then mark a bad commit and a known-good commit.",
    );
  }

  if (sub === "terms") {
    return {
      nextState: state,
      lines: [
        line(
          `Your current terms are ${state.bisect.termGood} for the old state and ${state.bisect.termBad} for the new state.`,
          "muted",
        ),
      ],
      exitCode: 0,
      events: [],
    };
  }

  if (sub === "log") {
    return {
      nextState: state,
      lines: state.bisect.log.map((entry) => line(entry, "default")),
      exitCode: 0,
      events: [],
    };
  }

  if (sub === "visualize" || sub === "view") {
    const out = state.bisect.candidates.map((h) => {
      const c = state.commits[h];
      return line(
        `${h} ${c?.message.split("\n")[0] ?? ""}`,
        h === state.bisect?.current ? "accent" : "default",
      );
    });
    return { nextState: state, lines: out, exitCode: 0, events: [] };
  }

  if (sub === "reset") {
    const next = cloneRepoState(state);
    const origHead = next.bisect?.origHead;
    const wt = getActiveWorktree(next);
    const explicitTarget = parsed.args[1];
    if (explicitTarget) {
      const targetHash = resolveRevision(next, explicitTarget);
      if (!targetHash) return err(state, `error: we cannot bisect-reset to '${explicitTarget}'`);
      if (next.branches[explicitTarget]) {
        wt.head = { type: "branch", name: explicitTarget };
      } else {
        wt.head = { type: "detached", commit: targetHash };
      }
      applyWorktreeCheckout(next, next.commits[targetHash]?.tree ?? {});
    } else if (origHead) {
      wt.head = { ...origHead };
      const restoredHash = getHeadCommitHash(next);
      if (restoredHash) applyWorktreeCheckout(next, next.commits[restoredHash]?.tree ?? {});
    }
    next.bisect = null;
    const label =
      wt.head.type === "branch"
        ? `Switched to branch '${wt.head.name}'`
        : `HEAD is now at ${wt.head.commit}`;
    return {
      nextState: next,
      lines: [line(`Previous HEAD position restored. ${label}`, "success")],
      exitCode: 0,
      events: [{ type: "head-moved", from: state.bisect.current, to: getHeadCommitHash(next) }],
    };
  }

  if (
    sub === "bad" ||
    sub === state.bisect.termBad ||
    sub === "good" ||
    sub === state.bisect.termGood ||
    sub === "skip"
  ) {
    const next = cloneRepoState(state);
    const bisect = next.bisect;
    if (!bisect) return err(state, "error: no bisect active");
    const targetRef = parsed.args[1] ?? "HEAD";
    const hash = resolveRevision(next, targetRef);
    if (!hash) return err(state, `fatal: Bad rev input: ${targetRef}`);

    if (sub === "bad" || sub === bisect.termBad) {
      bisect.bad = hash;
      bisect.log.push(`git bisect ${bisect.termBad} ${hash}`);
    } else if (sub === "good" || sub === bisect.termGood) {
      if (!bisect.good.includes(hash)) bisect.good.push(hash);
      bisect.log.push(`git bisect ${bisect.termGood} ${hash}`);
    } else {
      if (!bisect.skipped.includes(hash)) bisect.skipped.push(hash);
      bisect.log.push(`git bisect skip ${hash}`);
    }

    const step = advanceBisectStep(next, bisect);
    return { nextState: next, lines: step.lines, exitCode: 0, events: step.events };
  }

  if (sub === "run") {
    const runner = parsed.args.slice(1).join(" ").trim();
    if (runner !== "test" && runner !== "npm test" && runner !== "./test.sh") {
      return err(
        state,
        `bisect run: unsupported test command '${runner}'. Allowed workspace runners: 'test', 'npm test'.`,
        "Run 'git bisect run test' to automatically execute the benchmark suite at every binary-search midpoint.",
      );
    }

    const next = cloneRepoState(state);
    const bisect = next.bisect;
    if (!bisect?.bad || bisect.good.length === 0) {
      return err(
        state,
        "error: mark both a bad and a good commit before running 'git bisect run test'",
      );
    }

    const out: TerminalLine[] = [];
    const events: GraphAnimationEvent[] = [];
    let safety = 0;

    while (safety < 20) {
      safety++;
      const current = bisect.current;
      if (!current) break;
      const commit = next.commits[current];
      const status = commit?.testStatus ?? "pass";
      out.push(
        line(
          `running '${runner}' @ ${current} -> ${status.toUpperCase()}`,
          status === "fail" ? "error" : status === "skip" ? "warning" : "success",
        ),
      );

      if (status === "skip") {
        bisect.skipped.push(current);
        bisect.log.push(`git bisect skip ${current}`);
      } else if (status === "fail") {
        bisect.bad = current;
        bisect.log.push(`git bisect bad ${current}`);
      } else {
        bisect.good.push(current);
        bisect.log.push(`git bisect good ${current}`);
      }

      const step = advanceBisectStep(next, bisect);
      out.push(...step.lines);
      events.push(...step.events);
      if (bisect.candidates.length <= 1) break;
    }

    return { nextState: next, lines: out, exitCode: 0, events };
  }

  return err(state, `error: unknown bisect subcommand '${sub}'`);
}

function normalizeWorktreePath(raw: string): string | null {
  const cleaned = raw.replaceAll("\\", "/").replace(/\/+$/, "");
  if (!cleaned || cleaned.includes("\0")) return null;
  if (cleaned.startsWith("../")) {
    const leaf = safePath(cleaned.slice(3));
    return leaf ? `/repo/${leaf}` : null;
  }
  if (cleaned.startsWith("/repo/")) {
    const leaf = safePath(cleaned.slice(6));
    return leaf ? `/repo/${leaf}` : null;
  }
  const rel = safePath(cleaned);
  return rel ? `/repo/providence-365/${rel}` : null;
}

export function runWorktree(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0] ?? "list";

  if (sub === "list") {
    const porcelain = getFlagBool(parsed, "porcelain");
    const out: TerminalLine[] = [];
    for (const wt of Object.values(state.worktrees)) {
      const hash =
        wt.head.type === "detached" ? wt.head.commit : (state.branches[wt.head.name] ?? "0000000");
      if (porcelain) {
        out.push(line(`worktree ${wt.path}`, "default"));
        out.push(line(`HEAD ${hash}`, "muted"));
        out.push(
          line(
            wt.head.type === "branch" ? `branch refs/heads/${wt.head.name}` : "detached",
            "muted",
          ),
        );
        if (wt.locked) out.push(line(`locked ${wt.lockReason ?? ""}`.trim(), "warning"));
        out.push(line("", "default"));
      } else {
        const refLabel = wt.head.type === "branch" ? `[${wt.head.name}]` : "(detached HEAD)";
        const activeMark = wt.id === state.activeWorktreeId ? "*" : " ";
        const lockLabel = wt.locked ? " locked" : "";
        out.push(
          line(
            `${activeMark} ${wt.path.padEnd(28)} ${hash} ${refLabel}${lockLabel}`,
            wt.id === state.activeWorktreeId ? "accent" : "default",
          ),
        );
      }
    }
    return { nextState: state, lines: out, exitCode: 0, events: [] };
  }

  if (sub === "add") {
    const rawPath = parsed.args[1];
    if (!rawPath)
      return err(state, "usage: git worktree add [-b <branch>] [--detach] <path> [<commit>]");
    const fullPath = normalizeWorktreePath(rawPath);
    if (!fullPath) return err(state, `fatal: invalid worktree path '${rawPath}'`);
    if (Object.values(state.worktrees).some((w) => w.path === fullPath)) {
      return err(state, `fatal: '${fullPath}' already exists as a registered worktree`);
    }

    const createBranch = getFlagString(parsed, "branch");
    const forceCreateBranch = getFlagString(parsed, "force-branch");
    const detach = getFlagBool(parsed, "detach");
    const revArg = parsed.args[2] ?? "HEAD";
    const targetHash = resolveRevision(state, revArg);
    if (!targetHash) return err(state, `fatal: invalid reference: ${revArg}`);

    const next = cloneRepoState(state);
    const branchName = createBranch ?? forceCreateBranch;
    let head: RepoState["worktrees"][string]["head"];

    if (branchName) {
      if (!isValidBranchName(branchName)) {
        return err(state, `fatal: '${branchName}' is not a valid branch name`);
      }
      if (next.branches[branchName] && !forceCreateBranch) {
        return err(state, `fatal: a branch named '${branchName}' already exists`);
      }
      setBranchTip(next, branchName, targetHash);
      head = { type: "branch", name: branchName };
    } else if (!detach && next.branches[revArg]) {
      const inUse = Object.values(next.worktrees).some(
        (w) => w.head.type === "branch" && w.head.name === revArg,
      );
      if (inUse) {
        return err(
          state,
          `fatal: '${revArg}' is already used by another worktree`,
          "Pass -b <new-branch> to create a new branch for this worktree, or --detach.",
        );
      }
      head = { type: "branch", name: revArg };
    } else {
      head = { type: "detached", commit: targetHash };
    }

    const tree = next.commits[targetHash]?.tree ?? {};
    const id = `wt-${next.counter + 1}`;
    next.counter += 1;
    next.worktrees[id] = {
      id,
      path: fullPath,
      head,
      workingTree: cloneStringRecord(tree),
      index: buildIndexFromTree(tree),
    };

    return {
      nextState: next,
      lines: [
        line(
          `Preparing worktree (${branchName ? `new branch '${branchName}'` : head.type === "branch" ? `branch '${head.name}'` : "detached HEAD"})`,
          "accent",
        ),
        line(`HEAD is now at ${targetHash} in ${fullPath}`, "success"),
      ],
      exitCode: 0,
      events: [
        {
          type: "worktree-added",
          path: fullPath,
          branch: head.type === "branch" ? head.name : null,
        },
      ],
    };
  }

  if (sub === "lock" || sub === "unlock") {
    const targetPath = parsed.args[1] ? normalizeWorktreePath(parsed.args[1]) : null;
    if (!targetPath) return err(state, `usage: git worktree ${sub} <path>`);
    const next = cloneRepoState(state);
    const match = Object.values(next.worktrees).find((w) => w.path === targetPath);
    if (!match) return err(state, `fatal: '${targetPath}' is not a working tree`);
    if (match.id === "main") return err(state, "fatal: cannot lock or unlock main working tree");
    match.locked = sub === "lock";
    const reason = getFlagString(parsed, "reason");
    if (sub === "lock" && reason) match.lockReason = reason;
    if (sub === "unlock") delete match.lockReason;
    return {
      nextState: next,
      lines: [
        line(`Worktree '${targetPath}' ${sub === "lock" ? "locked" : "unlocked"}.`, "success"),
      ],
      exitCode: 0,
      events: [],
    };
  }

  if (sub === "move") {
    const oldPath = parsed.args[1] ? normalizeWorktreePath(parsed.args[1]) : null;
    const newPath = parsed.args[2] ? normalizeWorktreePath(parsed.args[2]) : null;
    if (!oldPath || !newPath) return err(state, "usage: git worktree move <worktree> <new-path>");
    const next = cloneRepoState(state);
    const match = Object.values(next.worktrees).find((w) => w.path === oldPath);
    if (!match || match.id === "main") return err(state, `fatal: cannot move '${oldPath}'`);
    match.path = newPath;
    return {
      nextState: next,
      lines: [line(`Moved worktree to ${newPath}`, "success")],
      exitCode: 0,
      events: [],
    };
  }

  if (sub === "remove") {
    const force = getFlagBool(parsed, "force");
    const targetPath = parsed.args[1] ? normalizeWorktreePath(parsed.args[1]) : null;
    if (!targetPath) return err(state, "usage: git worktree remove [-f] <path>");
    const next = cloneRepoState(state);
    const match = Object.values(next.worktrees).find((w) => w.path === targetPath);
    if (!match) return err(state, `fatal: '${targetPath}' is not a working tree`);
    if (match.id === "main") return err(state, "fatal: cannot remove main working tree");
    if (match.locked && !force)
      return err(state, `fatal: cannot remove a locked working tree '${targetPath}'`);
    if (next.activeWorktreeId === match.id) {
      next.activeWorktreeId = "main";
    }
    delete next.worktrees[match.id];
    return {
      nextState: next,
      lines: [line(`Removed worktree '${targetPath}'.`, "success")],
      exitCode: 0,
      events: [{ type: "worktree-removed", path: targetPath }],
    };
  }

  if (sub === "prune") {
    return {
      nextState: state,
      lines: [line("Pruned stale worktree administrative files.", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  return err(state, `error: unknown worktree subcommand '${sub}'`);
}

export function runRerere(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0] ?? "status";
  if (state.config["rerere.enabled"] !== "true" && sub !== "gc") {
    return {
      nextState: state,
      lines: [
        line("rerere is disabled. Enable it with: git config rerere.enabled true", "warning"),
      ],
      exitCode: 0,
      events: [],
    };
  }

  const entries = Object.values(state.rerere);
  if (sub === "status") {
    const recorded = entries.map((e) =>
      line(
        `${e.path} (${e.resolved ? "recorded resolution" : "preimage only"})`,
        e.resolved ? "success" : "warning",
      ),
    );
    return {
      nextState: state,
      lines: recorded.length > 0 ? recorded : [line("(no recorded rerere entries)", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  if (sub === "remaining") {
    const unresolved = entries.filter((e) => !e.resolved).map((e) => line(e.path, "warning"));
    return {
      nextState: state,
      lines:
        unresolved.length > 0
          ? unresolved
          : [line("(no remaining unresolved rerere conflicts)", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  if (sub === "diff") {
    const out: TerminalLine[] = [];
    for (const e of entries) {
      out.push(line(`--- a/${e.path} (recorded conflict)`, "diff-del"));
      out.push(line(`+++ b/${e.path} (recorded resolution)`, "diff-add"));
      out.push(line(e.postimage ?? "(not resolved yet)", "default"));
    }
    return {
      nextState: state,
      lines: out.length > 0 ? out : [line("(no rerere diffs)", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  if (sub === "forget") {
    const target = parsed.args[1] ? safePath(parsed.args[1]) : null;
    if (!target) return err(state, "usage: git rerere forget <path>");
    const next = cloneRepoState(state);
    let removed = 0;
    for (const key of Object.keys(next.rerere)) {
      if (next.rerere[key]?.path === target) {
        delete next.rerere[key];
        removed++;
      }
    }
    return {
      nextState: next,
      lines: [line(`Forgot ${removed} recorded resolution(s) for '${target}'.`, "muted")],
      exitCode: 0,
      events: [],
    };
  }

  if (sub === "gc") {
    return {
      nextState: state,
      lines: [line("Garbage-collected old rerere cache entries.", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  return err(state, `error: unknown rerere subcommand '${sub}'`);
}

export function runFilterRepo(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const pathTarget = getFlagString(parsed, "path");
  const invertPaths = getFlagBool(parsed, "invert-paths");
  const renameSpec = getFlagString(parsed, "path-rename");
  const replaceSpec = getFlagString(parsed, "replace-text");
  const dryRun = getFlagBool(parsed, "dry-run");

  if (!pathTarget && !renameSpec && !replaceSpec) {
    return err(
      state,
      "usage: git filter-repo [--path <file> [--invert-paths]] [--path-rename <old>:<new>] [--replace-text <find==>replace>] [--dry-run]",
      "Example: git filter-repo --path training_data_leaked_keys.csv --invert-paths",
    );
  }

  const normalizedPath = pathTarget ? safePath(pathTarget) : null;
  if (pathTarget && !normalizedPath) {
    return err(state, `fatal: invalid --path '${pathTarget}'`);
  }

  let renameFrom: string | null = null;
  let renameTo: string | null = null;
  if (renameSpec) {
    const [fromRaw, toRaw] = renameSpec.split(":");
    renameFrom = fromRaw ? safePath(fromRaw) : null;
    renameTo = toRaw ? safePath(toRaw) : null;
    if (!renameFrom || !renameTo) {
      return err(state, "fatal: --path-rename expects <old>:<new>");
    }
  }

  let replaceFind: string | null = null;
  let replaceWith = "***REMOVED***";
  if (replaceSpec) {
    if (replaceSpec.includes("==>")) {
      const [lhs, rhs] = replaceSpec.split("==>");
      replaceFind = lhs ?? "";
      replaceWith = rhs ?? "***REMOVED***";
    } else {
      replaceFind = replaceSpec;
    }
    if (!replaceFind) return err(state, "fatal: empty --replace-text needle");
  }

  const next = cloneRepoState(state);
  const reachable = getReachableCommits(next, getAllReferencedRoots(next));

  const topoOrder: CommitNode[] = [];
  const visited = new Set<string>();
  const visit = (hash: string): void => {
    if (visited.has(hash) || !reachable.has(hash)) return;
    visited.add(hash);
    const node = next.commits[hash];
    if (!node) return;
    for (const p of node.parents) visit(p);
    topoOrder.push(node);
  };
  for (const h of reachable) visit(h);

  const hashMap = new Map<string, string>();
  let rewrittenCount = 0;

  for (const oldCommit of topoOrder) {
    const newTree = createSafeRecord<string>();
    for (const filePath of Object.keys(oldCommit.tree)) {
      const content = oldCommit.tree[filePath];
      if (content === undefined) continue;

      if (normalizedPath) {
        const matches = filePath === normalizedPath || filePath.startsWith(`${normalizedPath}/`);
        if (invertPaths && matches) continue;
        if (!invertPaths && !matches) continue;
      }

      let finalPath = filePath;
      if (renameFrom && renameTo && filePath === renameFrom) {
        finalPath = renameTo;
      }
      if (isForbiddenKey(finalPath)) continue;
      assertSafeKey(finalPath);

      const finalContent =
        replaceFind !== null ? content.replaceAll(replaceFind, replaceWith) : content;
      newTree[finalPath] = finalContent;
    }

    const mappedParents = oldCommit.parents.map((p) => hashMap.get(p) ?? p);
    const rewritten = createCommitObject(next, {
      parents: mappedParents,
      tree: newTree,
      message: oldCommit.message,
      author: oldCommit.author,
      email: oldCommit.email,
      ...(oldCommit.testStatus ? { testStatus: oldCommit.testStatus } : {}),
    });
    hashMap.set(oldCommit.hash, rewritten.hash);
    rewrittenCount++;
  }

  if (dryRun) {
    return {
      nextState: state,
      lines: [
        line(
          `Dry run: would rewrite ${rewrittenCount} commit(s) across repository history.`,
          "warning",
        ),
      ],
      exitCode: 0,
      events: [],
    };
  }

  for (const branch of Object.keys(next.branches)) {
    const oldTip = next.branches[branch];
    if (oldTip && hashMap.has(oldTip)) {
      next.branches[branch] = hashMap.get(oldTip) ?? oldTip;
    }
  }
  for (const tagName of Object.keys(next.tags)) {
    const tag = next.tags[tagName];
    if (tag && hashMap.has(tag.target)) {
      tag.target = hashMap.get(tag.target) ?? tag.target;
    }
  }
  for (const wt of Object.values(next.worktrees)) {
    if (wt.head.type === "detached" && hashMap.has(wt.head.commit)) {
      wt.head = { type: "detached", commit: hashMap.get(wt.head.commit) ?? wt.head.commit };
    }
    const wtHash =
      wt.head.type === "detached" ? wt.head.commit : (next.branches[wt.head.name] ?? null);
    if (wtHash && next.commits[wtHash]) {
      wt.workingTree = cloneStringRecord(next.commits[wtHash]?.tree ?? {});
      wt.index = buildIndexFromTree(wt.workingTree);
    }
  }

  const headHash = getHeadCommitHash(next);
  if (headHash) {
    recordReflog(
      next,
      headHash,
      "filter-repo",
      `rewrote ${rewrittenCount} commit(s)`,
      getHeadBranchName(next),
    );
  }

  return {
    nextState: next,
    lines: [
      line(`Parsed ${rewrittenCount} commits`, "muted"),
      line(
        `Completely finished after rewriting ${rewrittenCount} commit(s). All reachable refs updated.`,
        "success",
      ),
      line(
        "Reminder: force-push rewritten branches safely using 'git push --force-with-lease'.",
        "accent",
      ),
    ],
    exitCode: 0,
    events: [{ type: "history-rewritten", rewrittenCount }],
  };
}
