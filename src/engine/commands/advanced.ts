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
import { err, line, ok } from "./shared";

function recomputeBisectCandidates(state: RepoState, bisect: BisectState): string[] {
  if (!bisect.bad || bisect.good.length === 0) return [];
  const badAnc = getAncestorsSet(state, bisect.bad);
  const goodAnc = new Set(bisect.good.flatMap((g) => [...getAncestorsSet(state, g)]));
  return getFirstParentChain(state, null, bisect.bad).filter(
    (h) => badAnc.has(h) && !goodAnc.has(h) && !bisect.skipped.includes(h),
  );
}

function advanceBisectStep(
  state: RepoState,
  bisect: BisectState,
): { lines: TerminalLine[]; events: GraphAnimationEvent[] } {
  const candidates = recomputeBisectCandidates(state, bisect);
  bisect.candidates = candidates;
  if (!bisect.bad || bisect.good.length === 0) {
    return {
      lines: [
        line(`status: waiting for both ${bisect.termGood} and ${bisect.termBad} commits`, "muted"),
      ],
      events: [],
    };
  }
  const withoutBad = candidates.filter((h) => h !== bisect.bad);
  if (candidates.length === 1 || withoutBad.length === 0) {
    const culprit = candidates[0] ?? bisect.bad;
    const commit = state.commits[culprit];
    bisect.current = culprit;
    getActiveWorktree(state).head = { type: "detached", commit: culprit };
    if (commit) applyWorktreeCheckout(state, commit.tree);
    return {
      lines: [
        line(`${culprit} is the first ${bisect.termBad} commit`, "success"),
        line(`commit ${culprit}`, "accent"),
        line(`Author: ${commit?.author ?? "Unknown"}`, "muted"),
        line(`    ${commit?.message.split("\n")[0] ?? ""}`, "default"),
      ],
      events: [{ type: "bisect-step", current: culprit, remaining: 1 }],
    };
  }
  const nextPick = withoutBad[Math.floor(withoutBad.length / 2)] ?? withoutBad[0] ?? bisect.bad;
  bisect.current = nextPick;
  bisect.stepsTaken += 1;
  getActiveWorktree(state).head = { type: "detached", commit: nextPick };
  const commit = state.commits[nextPick];
  if (commit) applyWorktreeCheckout(state, commit.tree);
  const steps = Math.max(1, Math.ceil(Math.log2(candidates.length)));
  return {
    lines: [
      line(
        `Bisecting: ${candidates.length} revisions left to test after this (roughly ${steps} steps)`,
        "accent",
      ),
      line(`[${nextPick}] ${commit?.message.split("\n")[0] ?? ""}`, "default"),
    ],
    events: [{ type: "bisect-step", current: nextPick, remaining: candidates.length }],
  };
}

function bisectStart(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const next = cloneRepoState(state);
  const termGood = getFlagString(parsed, "term-old") ?? "good";
  const termBad = getFlagString(parsed, "term-new") ?? "bad";
  const bisect: BisectState = {
    active: true,
    good: [],
    bad: null,
    skipped: [],
    candidates: [],
    current: getHeadCommitHash(next),
    origHead: { ...getActiveWorktree(next).head },
    stepsTaken: 0,
    log: ["git bisect start"],
    termGood,
    termBad,
  };
  const badArg = parsed.args[1];
  if (badArg) {
    const badHash = resolveRevision(next, badArg);
    if (!badHash) return err(state, `fatal: Bad rev input: ${badArg}`);
    bisect.bad = badHash;
    bisect.log.push(`git bisect ${termBad} ${badHash}`);
  }
  for (const gArg of parsed.args.slice(2)) {
    const gHash = resolveRevision(next, gArg);
    if (!gHash) return err(state, `fatal: Bad rev input: ${gArg}`);
    bisect.good.push(gHash);
    bisect.log.push(`git bisect ${termGood} ${gHash}`);
  }
  next.bisect = bisect;
  const step = advanceBisectStep(next, bisect);
  return ok(next, step.lines, step.events);
}

function bisectReset(state: RepoState, explicitTarget?: string): ExecutionResult {
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  if (explicitTarget) {
    const hash = resolveRevision(next, explicitTarget);
    if (!hash) return err(state, `error: we cannot bisect-reset to '${explicitTarget}'`);
    wt.head = next.branches[explicitTarget]
      ? { type: "branch", name: explicitTarget }
      : { type: "detached", commit: hash };
    applyWorktreeCheckout(next, next.commits[hash]?.tree ?? {});
  } else if (next.bisect?.origHead) {
    wt.head = { ...next.bisect.origHead };
    const restored = getHeadCommitHash(next);
    if (restored) applyWorktreeCheckout(next, next.commits[restored]?.tree ?? {});
  }
  const prev = next.bisect?.current ?? null;
  next.bisect = null;
  const label =
    wt.head.type === "branch"
      ? `Switched to branch '${wt.head.name}'`
      : `HEAD is now at ${wt.head.commit}`;
  return ok(
    next,
    [line(`Previous HEAD position restored. ${label}`, "success")],
    [{ type: "head-moved", from: prev, to: getHeadCommitHash(next) }],
  );
}

function bisectRun(state: RepoState, runner: string): ExecutionResult {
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
  const toneByStatus: Record<"pass" | "fail" | "skip", TerminalLine["tone"]> = {
    pass: "success",
    fail: "error",
    skip: "warning",
  };
  for (let i = 0; i < 20 && bisect.current; i++) {
    const current = bisect.current;
    const status = next.commits[current]?.testStatus ?? "pass";
    out.push(
      line(`running '${runner}' @ ${current} -> ${status.toUpperCase()}`, toneByStatus[status]),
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
  return ok(next, out, events);
}

function bisectMark(state: RepoState, sub: string, targetRef: string): ExecutionResult {
  const next = cloneRepoState(state);
  const bisect = next.bisect;
  if (!bisect) return err(state, "error: no bisect active");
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
  return ok(next, step.lines, step.events);
}

const BISECT_INFO_SUBS: Record<string, (state: RepoState) => ExecutionResult> = {
  terms: (s) =>
    ok(s, [
      line(
        `Your current terms are ${s.bisect?.termGood} for the old state and ${s.bisect?.termBad} for the new state.`,
        "muted",
      ),
    ]),
  log: (s) =>
    ok(
      s,
      (s.bisect?.log ?? []).map((e) => line(e, "default")),
    ),
  visualize: (s) =>
    ok(
      s,
      (s.bisect?.candidates ?? []).map((h) =>
        line(
          `${h} ${s.commits[h]?.message.split("\n")[0] ?? ""}`,
          h === s.bisect?.current ? "accent" : "default",
        ),
      ),
    ),
};

export function runBisect(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0];
  if (!sub)
    return err(
      state,
      "usage: git bisect (start [<bad> [<good>]] | bad | good | skip | run test | log | visualize | reset)",
    );
  if (sub === "start") return bisectStart(state, parsed);
  if (!state.bisect?.active) {
    return err(
      state,
      "You need to start by 'git bisect start'",
      "Begin binary search with 'git bisect start', then mark a bad commit and a known-good commit.",
    );
  }
  const infoFn = BISECT_INFO_SUBS[sub === "view" ? "visualize" : sub];
  if (infoFn) return infoFn(state);
  if (sub === "reset") return bisectReset(state, parsed.args[1]);
  if (sub === "run") return bisectRun(state, parsed.args.slice(1).join(" ").trim());
  const markTerms = new Set(["bad", "good", "skip", state.bisect.termBad, state.bisect.termGood]);
  if (!markTerms.has(sub)) return err(state, `error: unknown bisect subcommand '${sub}'`);
  return bisectMark(state, sub, parsed.args[1] ?? "HEAD");
}

const TRAILING_SLASH_RE = /\/+$/;

function normalizeWorktreePath(raw: string): string | null {
  const cleaned = raw.replaceAll("\\", "/").replace(TRAILING_SLASH_RE, "");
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

function formatWorktreeEntry(
  state: RepoState,
  wt: RepoState["worktrees"][string],
  porcelain: boolean,
): TerminalLine[] {
  const hash =
    wt.head.type === "detached" ? wt.head.commit : (state.branches[wt.head.name] ?? "0000000");
  if (porcelain) {
    const refLine = wt.head.type === "branch" ? `branch refs/heads/${wt.head.name}` : "detached";
    return [
      line(`worktree ${wt.path}`, "default"),
      line(`HEAD ${hash}`, "muted"),
      line(refLine, "muted"),
      ...(wt.locked ? [line(`locked ${wt.lockReason ?? ""}`.trim(), "warning")] : []),
      line("", "default"),
    ];
  }
  const refLabel = wt.head.type === "branch" ? `[${wt.head.name}]` : "(detached HEAD)";
  const mark = wt.id === state.activeWorktreeId ? "*" : " ";
  const tone = wt.id === state.activeWorktreeId ? "accent" : "default";
  return [
    line(`${mark} ${wt.path.padEnd(28)} ${hash} ${refLabel}${wt.locked ? " locked" : ""}`, tone),
  ];
}

function worktreeList(state: RepoState, porcelain: boolean): ExecutionResult {
  const out = Object.values(state.worktrees).flatMap((wt) =>
    formatWorktreeEntry(state, wt, porcelain),
  );
  return ok(state, out);
}

function resolveWorktreeHead(
  state: RepoState,
  next: RepoState,
  parsed: ParsedCommand,
  revArg: string,
  targetHash: string,
): { head: RepoState["worktrees"][string]["head"]; prepLabel: string } | ExecutionResult {
  const forceBranch = getFlagString(parsed, "force-branch");
  const branchName = getFlagString(parsed, "branch") ?? forceBranch;
  if (branchName) {
    if (!isValidBranchName(branchName))
      return err(state, `fatal: '${branchName}' is not a valid branch name`);
    if (next.branches[branchName] && !forceBranch)
      return err(state, `fatal: a branch named '${branchName}' already exists`);
    setBranchTip(next, branchName, targetHash);
    return { head: { type: "branch", name: branchName }, prepLabel: `new branch '${branchName}'` };
  }
  if (!getFlagBool(parsed, "detach") && next.branches[revArg]) {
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
    return { head: { type: "branch", name: revArg }, prepLabel: `branch '${revArg}'` };
  }
  return { head: { type: "detached", commit: targetHash }, prepLabel: "detached HEAD" };
}

function worktreeAdd(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const rawPath = parsed.args[1];
  if (!rawPath)
    return err(state, "usage: git worktree add [-b <branch>] [--detach] <path> [<commit>]");
  const fullPath = normalizeWorktreePath(rawPath);
  if (!fullPath) return err(state, `fatal: invalid worktree path '${rawPath}'`);
  if (Object.values(state.worktrees).some((w) => w.path === fullPath)) {
    return err(state, `fatal: '${fullPath}' already exists as a registered worktree`);
  }
  const revArg = parsed.args[2] ?? "HEAD";
  const targetHash = resolveRevision(state, revArg);
  if (!targetHash) return err(state, `fatal: invalid reference: ${revArg}`);

  const next = cloneRepoState(state);
  const resolved = resolveWorktreeHead(state, next, parsed, revArg, targetHash);
  if ("exitCode" in resolved) return resolved;

  const tree = next.commits[targetHash]?.tree ?? {};
  next.counter += 1;
  const id = `wt-${next.counter}`;
  next.worktrees[id] = {
    id,
    path: fullPath,
    head: resolved.head,
    workingTree: cloneStringRecord(tree),
    index: buildIndexFromTree(tree),
  };
  return ok(
    next,
    [
      line(`Preparing worktree (${resolved.prepLabel})`, "accent"),
      line(`HEAD is now at ${targetHash} in ${fullPath}`, "success"),
    ],
    [
      {
        type: "worktree-added",
        path: fullPath,
        branch: resolved.head.type === "branch" ? resolved.head.name : null,
      },
    ],
  );
}

function removeWorktree(
  state: RepoState,
  next: RepoState,
  match: RepoState["worktrees"][string],
  targetPath: string,
  force: boolean,
): ExecutionResult {
  if (match.locked && !force)
    return err(state, `fatal: cannot remove a locked working tree '${targetPath}'`);
  if (next.activeWorktreeId === match.id) next.activeWorktreeId = "main";
  delete next.worktrees[match.id];
  return ok(
    next,
    [line(`Removed worktree '${targetPath}'.`, "success")],
    [{ type: "worktree-removed", path: targetPath }],
  );
}

function mutateWorktree(
  state: RepoState,
  next: RepoState,
  match: RepoState["worktrees"][string],
  sub: string,
  targetPath: string,
  parsed: ParsedCommand,
): ExecutionResult {
  if (sub === "lock" || sub === "unlock") {
    match.locked = sub === "lock";
    const reason = getFlagString(parsed, "reason");
    if (sub === "lock" && reason) match.lockReason = reason;
    if (sub === "unlock") {
      next.worktrees[match.id] = {
        id: match.id,
        path: match.path,
        head: match.head,
        workingTree: match.workingTree,
        index: match.index,
        locked: false,
      };
    }
    return ok(next, [line(`Worktree '${targetPath}' ${sub}ed.`, "success")]);
  }
  if (sub === "move") {
    const newPath = parsed.args[2] ? normalizeWorktreePath(parsed.args[2]) : null;
    if (!newPath) return err(state, "usage: git worktree move <worktree> <new-path>");
    match.path = newPath;
    return ok(next, [line(`Moved worktree to ${newPath}`, "success")]);
  }
  if (sub === "remove") {
    return removeWorktree(state, next, match, targetPath, getFlagBool(parsed, "force"));
  }
  return err(state, `error: unknown worktree subcommand '${sub}'`);
}

export function runWorktree(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0] ?? "list";
  if (sub === "list") return worktreeList(state, getFlagBool(parsed, "porcelain"));
  if (sub === "add") return worktreeAdd(state, parsed);
  if (sub === "prune")
    return ok(state, [line("Pruned stale worktree administrative files.", "muted")]);
  const targetPath = parsed.args[1] ? normalizeWorktreePath(parsed.args[1]) : null;
  if (!targetPath) return err(state, `usage: git worktree ${sub} <path>`);
  const next = cloneRepoState(state);
  const match = Object.values(next.worktrees).find((w) => w.path === targetPath);
  if (!match) return err(state, `fatal: '${targetPath}' is not a working tree`);
  if (match.id === "main") return err(state, `fatal: cannot ${sub} main working tree`);
  return mutateWorktree(state, next, match, sub, targetPath, parsed);
}

function rerereForget(state: RepoState, rawTarget: string | undefined): ExecutionResult {
  const target = rawTarget ? safePath(rawTarget) : null;
  if (!target) return err(state, "usage: git rerere forget <path>");
  const next = cloneRepoState(state);
  let removed = 0;
  for (const key of Object.keys(next.rerere)) {
    if (next.rerere[key]?.path === target) {
      delete next.rerere[key];
      removed++;
    }
  }
  return ok(next, [line(`Forgot ${removed} recorded resolution(s) for '${target}'.`, "muted")]);
}

const RERERE_SUBS: Record<string, (state: RepoState, parsed: ParsedCommand) => ExecutionResult> = {
  status: (s) => {
    const lines = Object.values(s.rerere).map((e) =>
      line(
        `${e.path} (${e.resolved ? "recorded resolution" : "preimage only"})`,
        e.resolved ? "success" : "warning",
      ),
    );
    return ok(s, lines.length > 0 ? lines : [line("(no recorded rerere entries)", "muted")]);
  },
  remaining: (s) => {
    const lines = Object.values(s.rerere)
      .filter((e) => !e.resolved)
      .map((e) => line(e.path, "warning"));
    return ok(
      s,
      lines.length > 0 ? lines : [line("(no remaining unresolved rerere conflicts)", "muted")],
    );
  },
  diff: (s) => {
    const lines = Object.values(s.rerere).flatMap((e) => [
      line(`--- a/${e.path} (recorded conflict)`, "diff-del"),
      line(`+++ b/${e.path} (recorded resolution)`, "diff-add"),
      line(e.postimage ?? "(not resolved yet)", "default"),
    ]);
    return ok(s, lines.length > 0 ? lines : [line("(no rerere diffs)", "muted")]);
  },
  forget: (s, p) => rerereForget(s, p.args[1]),
  gc: (s) => ok(s, [line("Garbage-collected old rerere cache entries.", "muted")]),
};

export function runRerere(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0] ?? "status";
  if (state.config["rerere.enabled"] !== "true" && sub !== "gc") {
    return ok(state, [
      line("rerere is disabled. Enable it with: git config rerere.enabled true", "warning"),
    ]);
  }
  const handler = RERERE_SUBS[sub];
  return handler ? handler(state, parsed) : err(state, `error: unknown rerere subcommand '${sub}'`);
}

interface FilterSpec {
  path: string | null;
  invert: boolean;
  renameFrom: string | null;
  renameTo: string | null;
  replaceFind: string | null;
  replaceWith: string;
}

function parseRenamePair(spec: string | undefined): {
  from: string | null;
  to: string | null;
  error?: string;
} {
  if (!spec) return { from: null, to: null };
  const [a, b] = spec.split(":");
  const from = a ? safePath(a) : null;
  const to = b ? safePath(b) : null;
  return from && to
    ? { from, to }
    : { from: null, to: null, error: "fatal: --path-rename expects <old>:<new>" };
}

function parseReplacePair(spec: string | undefined): {
  find: string | null;
  replacement: string;
  error?: string;
} {
  if (!spec) return { find: null, replacement: "***REMOVED***" };
  const [lhs, rhs] = spec.includes("==>") ? spec.split("==>") : [spec, "***REMOVED***"];
  const find = lhs ?? "";
  return find
    ? { find, replacement: rhs ?? "***REMOVED***" }
    : { find: null, replacement: "***REMOVED***", error: "fatal: empty --replace-text needle" };
}

function parseFilterSpec(parsed: ParsedCommand): FilterSpec | { error: string; tip?: string } {
  const pathTarget = getFlagString(parsed, "path");
  const renameSpec = getFlagString(parsed, "path-rename");
  const replaceSpec = getFlagString(parsed, "replace-text");
  if (!pathTarget && !renameSpec && !replaceSpec) {
    return {
      error:
        "usage: git filter-repo [--path <file> [--invert-paths]] [--path-rename <old>:<new>] [--replace-text <find==>replace>] [--dry-run]",
      tip: "Example: git filter-repo --path training_data_leaked_keys.csv --invert-paths",
    };
  }
  const path = pathTarget ? safePath(pathTarget) : null;
  if (pathTarget && !path) return { error: `fatal: invalid --path '${pathTarget}'` };
  const ren = parseRenamePair(renameSpec);
  if (ren.error) return { error: ren.error };
  const rep = parseReplacePair(replaceSpec);
  if (rep.error) return { error: rep.error };
  return {
    path,
    invert: getFlagBool(parsed, "invert-paths"),
    renameFrom: ren.from,
    renameTo: ren.to,
    replaceFind: rep.find,
    replaceWith: rep.replacement,
  };
}

function filterTree(tree: Record<string, string>, spec: FilterSpec): Record<string, string> {
  const out = createSafeRecord<string>();
  for (const [filePath, content] of Object.entries(tree)) {
    if (spec.path) {
      const matches = filePath === spec.path || filePath.startsWith(`${spec.path}/`);
      if (spec.invert === matches) continue;
    }
    const finalPath =
      spec.renameFrom && spec.renameTo && filePath === spec.renameFrom ? spec.renameTo : filePath;
    if (isForbiddenKey(finalPath)) continue;
    assertSafeKey(finalPath);
    out[finalPath] =
      spec.replaceFind !== null ? content.replaceAll(spec.replaceFind, spec.replaceWith) : content;
  }
  return out;
}

function remapWorktreeAfterFilter(
  next: RepoState,
  wt: RepoState["worktrees"][string],
  hashMap: Map<string, string>,
): void {
  if (wt.head.type === "detached") {
    const mapped = hashMap.get(wt.head.commit);
    if (mapped) wt.head = { type: "detached", commit: mapped };
  }
  const wtHash =
    wt.head.type === "detached" ? wt.head.commit : (next.branches[wt.head.name] ?? null);
  const commit = wtHash ? next.commits[wtHash] : undefined;
  if (!commit) return;
  wt.workingTree = cloneStringRecord(commit.tree);
  wt.index = buildIndexFromTree(wt.workingTree);
}

function remapRefsAfterFilter(next: RepoState, hashMap: Map<string, string>): void {
  for (const [branch, oldTip] of Object.entries(next.branches)) {
    const mapped = hashMap.get(oldTip);
    if (mapped) next.branches[branch] = mapped;
  }
  for (const tag of Object.values(next.tags)) {
    const mapped = hashMap.get(tag.target);
    if (mapped) tag.target = mapped;
  }
  for (const wt of Object.values(next.worktrees)) remapWorktreeAfterFilter(next, wt, hashMap);
}

function collectTopoCommits(next: RepoState): CommitNode[] {
  const reachable = getReachableCommits(next, getAllReferencedRoots(next));
  const topo: CommitNode[] = [];
  const visited = new Set<string>();
  const visit = (hash: string): void => {
    if (visited.has(hash) || !reachable.has(hash)) return;
    visited.add(hash);
    const node = next.commits[hash];
    if (!node) return;
    for (const p of node.parents) visit(p);
    topo.push(node);
  };
  for (const h of reachable) visit(h);
  return topo;
}

export function runFilterRepo(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const spec = parseFilterSpec(parsed);
  if ("error" in spec) return err(state, spec.error, spec.tip);
  const next = cloneRepoState(state);
  const topo = collectTopoCommits(next);
  const hashMap = new Map<string, string>();
  for (const oldCommit of topo) {
    const rewritten = createCommitObject(next, {
      parents: oldCommit.parents.map((p) => hashMap.get(p) ?? p),
      tree: filterTree(oldCommit.tree, spec),
      message: oldCommit.message,
      author: oldCommit.author,
      email: oldCommit.email,
      ...(oldCommit.testStatus ? { testStatus: oldCommit.testStatus } : {}),
    });
    hashMap.set(oldCommit.hash, rewritten.hash);
  }
  if (getFlagBool(parsed, "dry-run")) {
    return ok(state, [
      line(`Dry run: would rewrite ${topo.length} commit(s) across repository history.`, "warning"),
    ]);
  }
  remapRefsAfterFilter(next, hashMap);
  const headHash = getHeadCommitHash(next);
  if (headHash)
    recordReflog(
      next,
      headHash,
      "filter-repo",
      `rewrote ${topo.length} commit(s)`,
      getHeadBranchName(next),
    );
  return ok(
    next,
    [
      line(`Parsed ${topo.length} commits`, "muted"),
      line(
        `Completely finished after rewriting ${topo.length} commit(s). All reachable refs updated.`,
        "success",
      ),
      line(
        "Reminder: force-push rewritten branches safely using 'git push --force-with-lease'.",
        "accent",
      ),
    ],
    [{ type: "history-rewritten", rewrittenCount: topo.length }],
  );
}
