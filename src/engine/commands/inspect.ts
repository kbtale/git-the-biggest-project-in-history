import { compileSafeRegex } from "../../security/safe-keys";
import { buildDiffHunks, diffLines, formatWordDiff, splitLines } from "../diff";
import { getFlagBool, getFlagString, type ParsedCommand } from "../parser";
import {
  computeWorkingStatus,
  getActiveWorktree,
  getAheadBehind,
  getAllReferencedRoots,
  getAncestorsSet,
  getFirstParentChain,
  getHeadBranchName,
  getHeadCommitHash,
  getHeadTree,
  matchesPathspec,
  resolveRevision,
  safePath,
  treeFromIndex,
} from "../repo-helpers";
import type {
  CommitNode,
  ExecutionResult,
  OperationState,
  RepoState,
  TerminalLine,
  WorkingFileStatus,
} from "../types";
import { err, line, ok } from "./shared";

const OP_STATUS_TEXT: Record<Exclude<OperationState["type"], "idle">, string> = {
  merging: "You have unmerged paths. (fix conflicts and run 'git commit')",
  rebasing: "Interactive/standard rebase in progress; run 'git rebase --continue' or '--abort'.",
  "interactive-rebase-plan": "Interactive rebase plan pending.",
  "cherry-picking":
    "You are currently cherry-picking; resolve conflicts and run 'git cherry-pick --continue'.",
  reverting: "You are currently reverting; resolve conflicts and run 'git revert --continue'.",
};

function getRemoteDecorations(state: RepoState, hash: string): string[] {
  const out: string[] = [];
  for (const r of Object.keys(state.remotes).sort()) {
    const tracking = state.remotes[r]?.tracking ?? {};
    for (const b of Object.keys(tracking).sort()) {
      if (tracking[b] === hash) out.push(`${r}/${b}`);
    }
  }
  return out;
}

function getDecorations(state: RepoState, hash: string): string[] {
  const wt = getActiveWorktree(state);
  const refs: string[] = wt.head.type === "detached" && wt.head.commit === hash ? ["HEAD"] : [];
  for (const name of Object.keys(state.branches).sort()) {
    if (state.branches[name] !== hash) continue;
    const isHead = wt.head.type === "branch" && wt.head.name === name;
    refs.push(isHead ? `HEAD -> ${name}` : name);
  }
  refs.push(...getRemoteDecorations(state, hash));
  for (const t of Object.keys(state.tags).sort()) {
    if (state.tags[t]?.target === hash) refs.push(`tag: ${t}`);
  }
  return refs;
}

function getTrackingSummary(state: RepoState, branch: string | null, upstream?: string): string {
  const headHash = getHeadCommitHash(state);
  const upHash = branch && upstream && headHash ? resolveRevision(state, upstream) : null;
  if (!headHash || !upHash) return "";
  const { ahead, behind } = getAheadBehind(state, headHash, upHash);
  const parts = [
    ...(ahead > 0 ? [`ahead ${ahead}`] : []),
    ...(behind > 0 ? [`behind ${behind}`] : []),
  ];
  return parts.length > 0 ? ` [${parts.join(", ")}]` : "";
}

function shortStatusTone(s: WorkingFileStatus): TerminalLine["tone"] {
  if (s.conflicted) return "error";
  if (s.staged !== " ") return "success";
  if (s.unstaged === "?") return "warning";
  return "default";
}

function stagedLabel(code: WorkingFileStatus["staged"]): string {
  if (code === "A") return "new file:";
  if (code === "D") return "deleted: ";
  return "modified:";
}

function appendStatusGroup(
  out: TerminalLine[],
  heading: string,
  headingTone: TerminalLine["tone"],
  items: WorkingFileStatus[],
  format: (s: WorkingFileStatus) => string,
  itemTone: TerminalLine["tone"],
): void {
  if (items.length === 0) return;
  out.push(line("", "default"), line(heading, headingTone));
  for (const item of items) out.push(line(format(item), itemTone));
}

function renderShortStatus(
  state: RepoState,
  parsed: ParsedCommand,
  statuses: WorkingFileStatus[],
  upstream: string | undefined,
  tracking: string,
): ExecutionResult {
  const wt = getActiveWorktree(state);
  const out: TerminalLine[] = [];
  if (getFlagBool(parsed, "branch")) {
    const hdr =
      wt.head.type === "branch"
        ? `## ${wt.head.name}${upstream ? `...${upstream}` : ""}${tracking}`
        : "## HEAD (no branch)";
    out.push(line(hdr, "accent"));
  }
  for (const s of statuses) {
    out.push(
      line(`${s.conflicted ? "UU" : `${s.staged}${s.unstaged}`} ${s.path}`, shortStatusTone(s)),
    );
  }
  return ok(state, out);
}

function appendStatusHeader(
  out: TerminalLine[],
  state: RepoState,
  upstream: string | undefined,
  tracking: string,
): void {
  const wt = getActiveWorktree(state);
  if (wt.head.type === "branch") {
    out.push(line(`On branch ${wt.head.name}`, "accent"));
    if (upstream) {
      out.push(
        line(
          tracking
            ? `Your branch and '${upstream}' status:${tracking}`
            : `Your branch is up to date with '${upstream}'.`,
          "muted",
        ),
      );
    }
  } else {
    out.push(line(`HEAD detached at ${wt.head.commit}`, "warning"));
  }
  if (state.operation.type !== "idle")
    out.push(line(OP_STATUS_TEXT[state.operation.type], "warning"));
  if (state.bisect?.active) {
    out.push(
      line(
        `You are currently bisecting (${state.bisect.candidates.length} suspect commits left).`,
        "warning",
      ),
    );
  }
}

export function runStatus(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const showIgnored = getFlagBool(parsed, "ignored");
  const untrackedMode = getFlagString(parsed, "untracked-files") ?? "normal";
  const branch = getHeadBranchName(state);
  const upstream = branch ? state.branchUpstreams[branch] : undefined;
  const tracking = getTrackingSummary(state, branch, upstream);
  const statuses = computeWorkingStatus(state).filter(
    (s) => (s.unstaged !== "!" || showIgnored) && (s.unstaged !== "?" || untrackedMode !== "no"),
  );
  if (getFlagBool(parsed, "short") || getFlagBool(parsed, "porcelain")) {
    return renderShortStatus(state, parsed, statuses, upstream, tracking);
  }
  const out: TerminalLine[] = [];
  appendStatusHeader(out, state, upstream, tracking);
  appendStatusGroup(
    out,
    "Unmerged paths:",
    "error",
    statuses.filter((s) => s.conflicted),
    (s) => `  both modified:   ${s.path}`,
    "error",
  );
  appendStatusGroup(
    out,
    "Changes to be committed:",
    "success",
    statuses.filter((s) => !s.conflicted && s.staged !== " "),
    (s) => `  ${stagedLabel(s.staged)}   ${s.path}`,
    "success",
  );
  appendStatusGroup(
    out,
    "Changes not staged for commit:",
    "warning",
    statuses.filter((s) => !s.conflicted && (s.unstaged === "M" || s.unstaged === "D")),
    (s) => `  ${s.unstaged === "D" ? "deleted: " : "modified:"}   ${s.path}`,
    "warning",
  );
  appendStatusGroup(
    out,
    "Untracked files:",
    "muted",
    statuses.filter((s) => !s.conflicted && s.unstaged === "?"),
    (s) => `  ${s.path}`,
    "warning",
  );
  appendStatusGroup(
    out,
    "Ignored files:",
    "muted",
    statuses.filter((s) => !s.conflicted && s.unstaged === "!"),
    (s) => `  ${s.path}`,
    "muted",
  );
  if (statuses.length === 0) out.push(line("nothing to commit, working tree clean", "success"));
  return ok(state, out);
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    count++;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}

function getChangedPaths(
  oldTree: Record<string, string>,
  newTree: Record<string, string>,
): string[] {
  return [...new Set([...Object.keys(oldTree), ...Object.keys(newTree)])]
    .filter((p) => oldTree[p] !== newTree[p])
    .sort();
}

function resolveRangeHashes(
  state: RepoState,
  revArg: string,
  symmetric: boolean,
): Set<string> | { error: string } {
  const [l, r] = revArg.split(symmetric ? "..." : "..");
  const lh = resolveRevision(state, l || "HEAD");
  const rh = resolveRevision(state, r || "HEAD");
  if (!lh || !rh) return { error: `fatal: ambiguous argument '${revArg}': unknown revision` };
  const ls = getAncestorsSet(state, lh);
  const rs = getAncestorsSet(state, rh);
  if (symmetric) {
    return new Set([...[...ls].filter((h) => !rs.has(h)), ...[...rs].filter((h) => !ls.has(h))]);
  }
  return new Set([...rs].filter((h) => !ls.has(h)));
}

function resolveLogHashes(
  state: RepoState,
  parsed: ParsedCommand,
): Set<string> | { error: string } {
  if (getFlagBool(parsed, "all")) {
    const out = new Set<string>();
    for (const root of getAllReferencedRoots(state)) {
      for (const h of getAncestorsSet(state, root)) out.add(h);
    }
    return out;
  }
  const revArg = parsed.args[0];
  if (revArg?.includes("...")) return resolveRangeHashes(state, revArg, true);
  if (revArg?.includes("..")) return resolveRangeHashes(state, revArg, false);
  const target = revArg ? resolveRevision(state, revArg) : getHeadCommitHash(state);
  if (!target)
    return { error: `fatal: ambiguous argument '${revArg ?? "HEAD"}': unknown revision` };
  if (getFlagBool(parsed, "first-parent")) return new Set(getFirstParentChain(state, null, target));
  return getAncestorsSet(state, target);
}

interface LogFilters {
  onlyMerges: boolean;
  noMerges: boolean;
  author?: string;
  grep?: string;
  pickaxeStr?: string;
  pickaxeRe: RegExp | null;
  pathspecs: string[];
}

function matchesPickaxe(
  parentTree: Record<string, string>,
  tree: Record<string, string>,
  changed: string[],
  f: LogFilters,
): boolean {
  if (f.pickaxeStr) {
    const needle = f.pickaxeStr;
    const hit = changed.some(
      (p) =>
        countOccurrences(parentTree[p] ?? "", needle) !== countOccurrences(tree[p] ?? "", needle),
    );
    if (!hit) return false;
  }
  if (f.pickaxeRe) {
    const re = f.pickaxeRe;
    const hit = changed.some((p) =>
      diffLines(parentTree[p] ?? "", tree[p] ?? "").some(
        (op) => op.kind !== "context" && re.test(op.text),
      ),
    );
    if (!hit) return false;
  }
  return true;
}

function matchesLogFilters(state: RepoState, commit: CommitNode, f: LogFilters): boolean {
  if (f.onlyMerges && commit.parents.length < 2) return false;
  if (f.noMerges && commit.parents.length > 1) return false;
  if (f.author && !commit.author.toLowerCase().includes(f.author)) return false;
  if (f.grep && !commit.message.toLowerCase().includes(f.grep)) return false;
  const parentTree = commit.parents[0] ? (state.commits[commit.parents[0]]?.tree ?? {}) : {};
  const changed = getChangedPaths(parentTree, commit.tree);
  if (f.pathspecs.length > 0 && !changed.some((p) => matchesPathspec(p, f.pathspecs))) return false;
  return matchesPickaxe(parentTree, commit.tree, changed, f);
}

function collectLogCommits(
  state: RepoState,
  parsed: ParsedCommand,
): CommitNode[] | { error: string } {
  const hashes = resolveLogHashes(state, parsed);
  if (!(hashes instanceof Set)) return hashes;
  const pickaxeRegexStr = getFlagString(parsed, "pickaxe-regex");
  const pickaxeRe = pickaxeRegexStr ? compileSafeRegex(pickaxeRegexStr) : null;
  if (pickaxeRegexStr && !pickaxeRe)
    return { error: `fatal: invalid or overly complex regex for -G: '${pickaxeRegexStr}'` };

  const author = getFlagString(parsed, "author")?.toLowerCase();
  const grep = getFlagString(parsed, "grep")?.toLowerCase();
  const pickaxeStr = getFlagString(parsed, "pickaxe-string");
  const filters: LogFilters = {
    onlyMerges: getFlagBool(parsed, "merges"),
    noMerges: getFlagBool(parsed, "no-merges"),
    ...(author ? { author } : {}),
    ...(grep ? { grep } : {}),
    ...(pickaxeStr ? { pickaxeStr } : {}),
    pickaxeRe,
    pathspecs: parsed.pathspecs,
  };
  let list = [...hashes]
    .map((h) => state.commits[h])
    .filter((c): c is CommitNode => Boolean(c))
    .sort((a, b) => b.timestamp - a.timestamp)
    .filter((c) => matchesLogFilters(state, c, filters));

  const maxRaw = getFlagString(parsed, "max-count");
  if (maxRaw) {
    const limit = Number.parseInt(maxRaw, 10);
    if (!Number.isNaN(limit) && limit >= 0) list = list.slice(0, limit);
  }
  return list;
}

function statusLetterOf(
  before: string | undefined,
  after: string | undefined,
): { code: "A" | "D" | "M"; tone: TerminalLine["tone"] } {
  if (before === undefined) return { code: "A", tone: "diff-add" };
  if (after === undefined) return { code: "D", tone: "diff-del" };
  return { code: "M", tone: "accent" };
}

function wordDiffTone(txt: string): TerminalLine["tone"] {
  if (txt.includes("{+")) return "diff-add";
  if (txt.includes("[-")) return "diff-del";
  return "default";
}

function hunkLineParts(kind: "context" | "add" | "del"): {
  prefix: string;
  tone: TerminalLine["tone"];
} {
  if (kind === "add") return { prefix: "+", tone: "diff-add" };
  if (kind === "del") return { prefix: "-", tone: "diff-del" };
  return { prefix: " ", tone: "muted" };
}

function formatSingleFileDiff(
  path: string,
  before: string | undefined,
  after: string | undefined,
  opts: { stat?: boolean; nameOnly?: boolean; nameStatus?: boolean; wordDiff?: boolean },
): TerminalLine[] {
  if (opts.nameOnly) return [line(path, "default")];
  if (opts.nameStatus) {
    const { code, tone } = statusLetterOf(before, after);
    return [line(`${code}\t${path}`, tone)];
  }
  if (opts.stat) {
    const ops = diffLines(before ?? "", after ?? "");
    const adds = ops.filter((o) => o.kind === "add").length;
    const dels = ops.filter((o) => o.kind === "del").length;
    return [
      line(
        ` ${path.padEnd(30)} | ${String(adds + dels).padStart(3)} ${"+".repeat(Math.min(adds, 20))}${"-".repeat(Math.min(dels, 20))}`,
        "muted",
      ),
    ];
  }
  const out = [line(`diff --git a/${path} b/${path}`, "accent")];
  if (opts.wordDiff) {
    for (const w of formatWordDiff(before ?? "", after ?? "")) out.push(line(w, wordDiffTone(w)));
    return out;
  }
  for (const hunk of buildDiffHunks(before ?? "", after ?? "")) {
    out.push(line(hunk.header, "diff-hunk"));
    for (const l of hunk.lines) {
      const { prefix, tone } = hunkLineParts(l.kind);
      out.push(line(`${prefix}${l.text}`, tone));
    }
  }
  return out;
}

function formatDiffLines(
  oldTree: Record<string, string>,
  newTree: Record<string, string>,
  opts: {
    stat?: boolean;
    nameOnly?: boolean;
    nameStatus?: boolean;
    wordDiff?: boolean;
    pathspecs?: string[];
  },
): TerminalLine[] {
  const paths = getChangedPaths(oldTree, newTree).filter((p) =>
    matchesPathspec(p, opts.pathspecs ?? []),
  );
  return paths.flatMap((path) => formatSingleFileDiff(path, oldTree[path], newTree[path], opts));
}

function renderCommitHeader(
  commit: CommitNode,
  refText: string,
  graphPrefix: string,
  bar: string,
  opts: { oneline: boolean; customFormat?: string },
): TerminalLine[] {
  const subject = commit.message.split("\n")[0] ?? "";
  if (opts.customFormat) {
    const rendered = opts.customFormat
      .replaceAll("%h", commit.hash)
      .replaceAll("%H", commit.hash)
      .replaceAll("%s", subject)
      .replaceAll("%an", commit.author)
      .replaceAll("%ae", commit.email)
      .replaceAll("%d", refText);
    return [line(`${graphPrefix}${rendered}`, "default")];
  }
  if (opts.oneline) {
    return [
      line(`${graphPrefix}${commit.hash}${refText} ${subject}`, refText ? "accent" : "default"),
    ];
  }
  return [
    line(`${graphPrefix}commit ${commit.hash}${refText}`, "accent"),
    ...(commit.parents.length > 1
      ? [line(`${bar}Merge: ${commit.parents.join(" ")}`, "muted")]
      : []),
    line(`${bar}Author: ${commit.author} <${commit.email}>`, "muted"),
    line("", "default"),
    ...commit.message.split("\n").map((m) => line(`${bar}    ${m}`, "default")),
    line("", "default"),
  ];
}

function formatLogCommit(
  state: RepoState,
  commit: CommitNode,
  opts: { oneline: boolean; graph: boolean; stat: boolean; patch: boolean; customFormat?: string },
): TerminalLine[] {
  const refs = getDecorations(state, commit.hash);
  const refText = refs.length > 0 ? ` (${refs.join(", ")})` : "";
  let graphPrefix = "";
  if (opts.graph) graphPrefix = commit.parents.length > 1 ? "*\\ " : "* ";
  const out = renderCommitHeader(commit, refText, graphPrefix, opts.graph ? "| " : "", opts);
  if (opts.stat || opts.patch) {
    const parentTree = commit.parents[0] ? (state.commits[commit.parents[0]]?.tree ?? {}) : {};
    out.push(...formatDiffLines(parentTree, commit.tree, { stat: opts.stat && !opts.patch }));
  }
  return out;
}

export function runLog(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const commits = collectLogCommits(state, parsed);
  if (!Array.isArray(commits)) return err(state, commits.error);
  const customFormat = getFlagString(parsed, "format");
  const opts = {
    oneline: getFlagBool(parsed, "oneline"),
    graph: getFlagBool(parsed, "graph"),
    stat: getFlagBool(parsed, "stat"),
    patch: getFlagBool(parsed, "patch"),
    ...(customFormat ? { customFormat } : {}),
  };
  const out = commits.flatMap((commit) => formatLogCommit(state, commit, opts));
  return ok(state, out.length > 0 ? out : [line("(no commits matched)", "muted")]);
}

function resolveCommitPairTrees(
  state: RepoState,
  aExpr: string,
  bExpr: string,
  errMsg: string,
): { oldTree: Record<string, string>; newTree: Record<string, string> } | { error: string } {
  const aHash = resolveRevision(state, aExpr);
  const bHash = resolveRevision(state, bExpr);
  if (!aHash || !bHash) return { error: errMsg };
  return { oldTree: state.commits[aHash]?.tree ?? {}, newTree: state.commits[bHash]?.tree ?? {} };
}

function resolveSingleArgDiffTrees(
  state: RepoState,
  expr: string,
  staged: boolean,
): { oldTree: Record<string, string>; newTree: Record<string, string> } | { error: string } {
  if (expr.includes("..")) {
    const [aExpr, bExpr] = expr.split(expr.includes("...") ? "..." : "..");
    return resolveCommitPairTrees(
      state,
      aExpr || "HEAD",
      bExpr || "HEAD",
      `fatal: bad revision '${expr}'`,
    );
  }
  const revHash = resolveRevision(state, expr);
  if (!revHash) return { error: `fatal: bad revision '${expr}'` };
  const wt = getActiveWorktree(state);
  return {
    oldTree: state.commits[revHash]?.tree ?? {},
    newTree: staged ? treeFromIndex(wt.index) : wt.workingTree,
  };
}

function resolveDiffTrees(
  state: RepoState,
  parsed: ParsedCommand,
  staged: boolean,
): { oldTree: Record<string, string>; newTree: Record<string, string> } | { error: string } {
  const first = parsed.args[0];
  if (parsed.args.length === 2) {
    return resolveCommitPairTrees(
      state,
      first ?? "",
      parsed.args[1] ?? "",
      "fatal: ambiguous revision argument",
    );
  }
  if (parsed.args.length === 1 && first) {
    return resolveSingleArgDiffTrees(state, first, staged);
  }
  const wt = getActiveWorktree(state);
  return staged
    ? { oldTree: getHeadTree(state), newTree: treeFromIndex(wt.index) }
    : { oldTree: treeFromIndex(wt.index), newTree: wt.workingTree };
}

const CONFLICT_MARKER_LINE_RE = /^(<{7}|={7}|>{7})/;

function checkConflictMarkers(tree: Record<string, string>): TerminalLine[] {
  const issues: TerminalLine[] = [];
  for (const path of Object.keys(tree).sort()) {
    const lines = splitLines(tree[path] ?? "");
    for (let idx = 0; idx < lines.length; idx++) {
      if (CONFLICT_MARKER_LINE_RE.test(lines[idx] ?? "")) {
        issues.push(line(`${path}:${idx + 1}: leftover conflict marker`, "error"));
      }
    }
  }
  return issues;
}

export function runDiff(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const trees = resolveDiffTrees(state, parsed, getFlagBool(parsed, "staged"));
  if ("error" in trees) return err(state, trees.error);
  if (getFlagBool(parsed, "check")) {
    const issues = checkConflictMarkers(trees.newTree);
    return issues.length > 0
      ? { nextState: state, lines: issues, exitCode: 2, events: [] }
      : ok(state, [line("No conflict markers or whitespace issues detected.", "success")]);
  }
  const lines = formatDiffLines(trees.oldTree, trees.newTree, {
    stat: getFlagBool(parsed, "stat"),
    nameOnly: getFlagBool(parsed, "name-only"),
    nameStatus: getFlagBool(parsed, "name-status"),
    wordDiff: getFlagBool(parsed, "word-diff"),
    pathspecs: parsed.pathspecs,
  });
  return ok(state, lines.length > 0 ? lines : [line("(no differences)", "muted")]);
}

function showRevFile(state: RepoState, target: string, colonIdx: number): ExecutionResult {
  const revPart = target.slice(0, colonIdx);
  const hash = resolveRevision(state, revPart);
  const file = safePath(target.slice(colonIdx + 1));
  if (!hash || !file) return err(state, `fatal: invalid object name '${target}'`);
  const content = state.commits[hash]?.tree[file];
  if (content === undefined)
    return err(state, `fatal: path '${file}' does not exist in '${revPart}'`);
  return ok(
    state,
    splitLines(content).map((t) => line(t, "default")),
  );
}

export function runShow(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const target = parsed.args[0] ?? "HEAD";
  const colonIdx = target.indexOf(":");
  if (colonIdx > 0 && !target.startsWith(":/")) return showRevFile(state, target, colonIdx);
  const hash = resolveRevision(state, target);
  const commit = hash ? state.commits[hash] : undefined;
  if (!commit) return err(state, `fatal: bad object ${target}`);

  const out: TerminalLine[] = [];
  const tag = state.tags[target];
  if (tag?.annotated) {
    out.push(
      line(`tag ${tag.name}`, "warning"),
      line(`Tagger: ${tag.tagger ?? "Heavig Release Bot"}`, "muted"),
      ...(tag.message
        ? [line("", "default"), line(tag.message, "default"), line("", "default")]
        : []),
    );
  }
  out.push(
    line(`commit ${commit.hash}`, "accent"),
    line(`Author: ${commit.author} <${commit.email}>`, "muted"),
    line("", "default"),
    ...commit.message.split("\n").map((m) => line(`    ${m}`, "default")),
    line("", "default"),
  );
  const parentTree = commit.parents[0] ? (state.commits[commit.parents[0]]?.tree ?? {}) : {};
  out.push(
    ...formatDiffLines(parentTree, commit.tree, {
      stat: getFlagBool(parsed, "stat"),
      nameOnly: getFlagBool(parsed, "name-only"),
    }),
  );
  return ok(state, out);
}

function parseLineRange(raw: string | undefined, total: number): [number, number] {
  const [rawStart, rawEnd] = (raw ?? "").split(",").map((n) => Number.parseInt(n, 10));
  const start = rawStart && !Number.isNaN(rawStart) ? Math.max(1, rawStart) : 1;
  const end = rawEnd && !Number.isNaN(rawEnd) ? Math.min(total, rawEnd) : total;
  return [start, end];
}

function formatBlameLine(
  history: CommitNode[],
  fallback: CommitNode | undefined,
  filePath: string,
  txt: string,
  lineNum: number,
  showEmail: boolean,
): TerminalLine {
  const blame = history.find((c) => splitLines(c.tree[filePath] ?? "").includes(txt)) ?? fallback;
  const who = showEmail ? `<${blame?.email ?? ""}>` : (blame?.author ?? "Unknown");
  return line(
    `${blame?.hash ?? "0000000"} (${who.padEnd(18)} ${String(lineNum).padStart(3)}) ${txt}`,
    "default",
  );
}

export function runBlame(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const showEmail = getFlagBool(parsed, "show-email");
  const cand = parsed.args.length >= 2 ? resolveRevision(state, parsed.args[0] ?? "") : null;
  const revHash = cand ?? getHeadCommitHash(state);
  const rawFile = cand ? parsed.args[1] : (parsed.pathspecs[0] ?? parsed.args[0]);
  const filePath = rawFile ? safePath(rawFile) : null;
  if (!filePath || !revHash)
    return err(state, "usage: git blame [-L <start>,<end>] [-e] [<rev>] [--] <file>");
  const target = state.commits[revHash];
  const content = target?.tree[filePath];
  if (content === undefined) return err(state, `fatal: no such path '${filePath}' in ${revHash}`);

  const history = getFirstParentChain(state, null, revHash)
    .map((h) => state.commits[h])
    .filter((c): c is CommitNode => Boolean(c));
  const fileLines = splitLines(content);
  const [start, end] = parseLineRange(getFlagString(parsed, "lines"), fileLines.length);
  const out: TerminalLine[] = [];
  for (let idx = start - 1; idx < end; idx++) {
    out.push(formatBlameLine(history, target, filePath, fileLines[idx] ?? "", idx + 1, showEmail));
  }
  return ok(state, out);
}

function formatGrepFileHits(
  prefix: string,
  path: string,
  hits: Array<{ num: number; text: string }>,
  opts: { filesOnly: boolean; countOnly: boolean; lineNum: boolean },
): TerminalLine[] {
  if (opts.filesOnly) return [line(`${prefix}${path}`, "accent")];
  if (opts.countOnly) return [line(`${prefix}${path}:${hits.length}`, "accent")];
  return hits.map((h) =>
    line(`${prefix}${path}:${opts.lineNum ? `${h.num}:` : ""}${h.text}`, "default"),
  );
}

function grepTree(
  tree: Record<string, string>,
  regex: RegExp,
  pathspecs: string[],
  prefix: string,
  opts: { filesOnly: boolean; countOnly: boolean; lineNum: boolean },
): TerminalLine[] {
  const out: TerminalLine[] = [];
  for (const path of Object.keys(tree).sort()) {
    if (!matchesPathspec(path, pathspecs)) continue;
    const hits = splitLines(tree[path] ?? "")
      .map((text, i) => ({ num: i + 1, text }))
      .filter((h) => regex.test(h.text));
    if (hits.length > 0) out.push(...formatGrepFileHits(prefix, path, hits, opts));
  }
  return out;
}

export function runGrep(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const pattern = parsed.args[0];
  if (!pattern) return err(state, "usage: git grep [-n] [-i] [-c] [-l] <pattern> [<rev>]");
  const regex = compileSafeRegex(pattern, getFlagBool(parsed, "ignore-case") ? "i" : "");
  if (!regex) return err(state, `fatal: invalid or unsafe regex pattern '${pattern}'`);

  const revArg = parsed.args[1];
  const revHash = revArg ? resolveRevision(state, revArg) : null;
  if (revArg && !revHash) return err(state, `fatal: bad revision '${revArg}'`);
  const tree = revHash
    ? (state.commits[revHash]?.tree ?? {})
    : getActiveWorktree(state).workingTree;
  const out = grepTree(tree, regex, parsed.pathspecs, revArg ? `${revArg}:` : "", {
    filesOnly: getFlagBool(parsed, "files-with-matches"),
    countOnly: getFlagBool(parsed, "count"),
    lineNum: getFlagBool(parsed, "line-number"),
  });
  return out.length === 0
    ? { nextState: state, lines: [], exitCode: 1, events: [] }
    : ok(state, out);
}

export function runShortlog(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const commits = collectLogCommits(state, parsed);
  if (!Array.isArray(commits)) return err(state, commits.error);
  const showEmail = getFlagBool(parsed, "email");
  const groups = new Map<string, CommitNode[]>();
  for (const c of commits) {
    const key = showEmail ? `${c.author} <${c.email}>` : c.author;
    const list = groups.get(key) ?? [];
    list.push(c);
    groups.set(key, list);
  }
  const sorted = [...groups.entries()].sort((a, b) =>
    getFlagBool(parsed, "numbered") ? b[1].length - a[1].length : a[0].localeCompare(b[0]),
  );
  const out: TerminalLine[] = [];
  const summary = getFlagBool(parsed, "summary");
  for (const [author, list] of sorted) {
    if (summary) {
      out.push(line(`${String(list.length).padStart(6)}\t${author}`, "default"));
      continue;
    }
    out.push(line(`${author} (${list.length}):`, "accent"));
    for (const c of list) out.push(line(`      ${c.message.split("\n")[0] ?? ""}`, "muted"));
  }
  return ok(state, out);
}

export function runRevParse(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (getFlagBool(parsed, "show-toplevel"))
    return ok(state, [line(getActiveWorktree(state).path, "default")]);
  const target = parsed.args[0] ?? "HEAD";
  if (getFlagBool(parsed, "abbrev-ref") && target === "HEAD") {
    const wt = getActiveWorktree(state);
    return ok(state, [line(wt.head.type === "branch" ? wt.head.name : "HEAD", "default")]);
  }
  const hash = resolveRevision(state, target);
  return hash
    ? ok(state, [line(hash, "default")])
    : err(state, `fatal: ambiguous argument '${target}': unknown revision`);
}

function catBlobObject(
  state: RepoState,
  target: string,
  colonIdx: number,
  showType: boolean,
  showSize: boolean,
): ExecutionResult {
  const hash = resolveRevision(state, target.slice(0, colonIdx));
  const file = safePath(target.slice(colonIdx + 1));
  const content = hash && file ? state.commits[hash]?.tree[file] : undefined;
  if (content === undefined) return err(state, `fatal: Not a valid object name ${target}`);
  if (showType) return ok(state, [line("blob", "default")]);
  if (showSize) return ok(state, [line(String(content.length), "default")]);
  return ok(
    state,
    splitLines(content).map((t) => line(t, "default")),
  );
}

export function runCatFile(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const showType = getFlagBool(parsed, "type");
  const showPretty = getFlagBool(parsed, "pretty");
  const showSize = getFlagBool(parsed, "size");
  const target = parsed.args[0];
  if (!target) return err(state, "usage: git cat-file (-t | -p | -s) <object>");
  const colonIdx = target.indexOf(":");
  if (colonIdx > 0) return catBlobObject(state, target, colonIdx, showType, showSize);

  const hash = resolveRevision(state, target);
  const commit = hash ? state.commits[hash] : undefined;
  if (!commit) return err(state, `fatal: Not a valid object name ${target}`);
  if (showType) return ok(state, [line("commit", "default")]);
  const rendered = [
    `tree ${commit.hash}t`,
    ...commit.parents.map((p) => `parent ${p}`),
    `author ${commit.author} <${commit.email}> ${commit.timestamp} +0000`,
    "",
    commit.message,
  ];
  if (showSize) return ok(state, [line(String(rendered.join("\n").length), "default")]);
  if (showPretty)
    return ok(
      state,
      rendered.map((t) => line(t, "default")),
    );
  return err(state, "usage: git cat-file (-t | -p | -s) <object>");
}
