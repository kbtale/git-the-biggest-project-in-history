import { compileSafeRegex } from "../../security/safe-keys";
import { buildDiffHunks, diffLines, formatWordDiff, splitLines } from "../diff";
import { getFlagBool, getFlagString, type ParsedCommand } from "../parser";
import {
  computeWorkingStatus,
  getActiveWorktree,
  getAheadBehind,
  getAllReferencedRoots,
  getAncestorsSet,
  getHeadBranchName,
  getHeadCommitHash,
  getHeadTree,
  matchesPathspec,
  resolveRevision,
  safePath,
  treeFromIndex,
} from "../repo-helpers";
import type { CommitNode, ExecutionResult, RepoState, TerminalLine } from "../types";

function ok(state: RepoState, lines: TerminalLine[]): ExecutionResult {
  return { nextState: state, lines, exitCode: 0, events: [] };
}

function err(state: RepoState, message: string, coachTip?: string): ExecutionResult {
  return {
    nextState: state,
    lines: [{ text: message, tone: "error" }],
    exitCode: 128,
    events: [],
    ...(coachTip ? { coachTip } : {}),
  };
}

function line(text: string, tone: TerminalLine["tone"] = "default"): TerminalLine {
  return { text, tone };
}

function getDecorations(state: RepoState, hash: string): string[] {
  const refs: string[] = [];
  const wt = getActiveWorktree(state);
  if (wt.head.type === "detached" && wt.head.commit === hash) {
    refs.push("HEAD");
  }
  for (const name of Object.keys(state.branches).sort()) {
    if (state.branches[name] === hash) {
      if (wt.head.type === "branch" && wt.head.name === name) {
        refs.push(`HEAD -> ${name}`);
      } else {
        refs.push(name);
      }
    }
  }
  for (const remoteName of Object.keys(state.remotes).sort()) {
    const remote = state.remotes[remoteName];
    if (!remote) continue;
    for (const branch of Object.keys(remote.tracking).sort()) {
      if (remote.tracking[branch] === hash) {
        refs.push(`${remoteName}/${branch}`);
      }
    }
  }
  for (const tagName of Object.keys(state.tags).sort()) {
    if (state.tags[tagName]?.target === hash) {
      refs.push(`tag: ${tagName}`);
    }
  }
  return refs;
}

export function runStatus(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const short = getFlagBool(parsed, "short") || getFlagBool(parsed, "porcelain");
  const showBranch = getFlagBool(parsed, "branch");
  const showIgnored = getFlagBool(parsed, "ignored");
  const untrackedMode = getFlagString(parsed, "untracked-files") ?? "normal";

  const wt = getActiveWorktree(state);
  const statuses = computeWorkingStatus(state).filter((item) => {
    if (item.unstaged === "!" && !showIgnored) return false;
    if (item.unstaged === "?" && untrackedMode === "no") return false;
    return true;
  });

  const headHash = getHeadCommitHash(state);
  const branchName = getHeadBranchName(state);
  const upstream = branchName ? state.branchUpstreams[branchName] : undefined;
  let trackingSummary = "";
  if (branchName && upstream && headHash) {
    const upstreamHash = resolveRevision(state, upstream);
    if (upstreamHash) {
      const { ahead, behind } = getAheadBehind(state, headHash, upstreamHash);
      if (ahead > 0 && behind > 0) {
        trackingSummary = ` [ahead ${ahead}, behind ${behind}]`;
      } else if (ahead > 0) {
        trackingSummary = ` [ahead ${ahead}]`;
      } else if (behind > 0) {
        trackingSummary = ` [behind ${behind}]`;
      }
    }
  }

  const out: TerminalLine[] = [];
  if (short) {
    if (showBranch) {
      const header =
        wt.head.type === "branch"
          ? `## ${wt.head.name}${upstream ? `...${upstream}` : ""}${trackingSummary}`
          : `## HEAD (no branch)`;
      out.push(line(header, "accent"));
    }
    for (const s of statuses) {
      const code = s.conflicted ? "UU" : `${s.staged}${s.unstaged}`;
      const tone: TerminalLine["tone"] = s.conflicted
        ? "error"
        : s.staged !== " "
          ? "success"
          : s.unstaged === "?"
            ? "warning"
            : "default";
      out.push(line(`${code} ${s.path}`, tone));
    }
    return ok(state, out);
  }

  if (wt.head.type === "branch") {
    out.push(line(`On branch ${wt.head.name}`, "accent"));
    if (upstream) {
      if (trackingSummary) {
        out.push(line(`Your branch and '${upstream}' status:${trackingSummary}`, "muted"));
      } else {
        out.push(line(`Your branch is up to date with '${upstream}'.`, "muted"));
      }
    }
  } else {
    out.push(line(`HEAD detached at ${wt.head.commit}`, "warning"));
  }

  if (state.operation.type === "merging") {
    out.push(line("You have unmerged paths. (fix conflicts and run 'git commit')", "warning"));
  } else if (state.operation.type === "rebasing") {
    out.push(
      line(
        "Interactive/standard rebase in progress; run 'git rebase --continue' or '--abort'.",
        "warning",
      ),
    );
  } else if (state.operation.type === "cherry-picking") {
    out.push(
      line(
        "You are currently cherry-picking; resolve conflicts and run 'git cherry-pick --continue'.",
        "warning",
      ),
    );
  } else if (state.operation.type === "reverting") {
    out.push(
      line(
        "You are currently reverting; resolve conflicts and run 'git revert --continue'.",
        "warning",
      ),
    );
  }

  if (state.bisect?.active) {
    out.push(
      line(
        `You are currently bisecting (${state.bisect.candidates.length} suspect commits left).`,
        "warning",
      ),
    );
  }

  const unmerged = statuses.filter((s) => s.conflicted);
  const staged = statuses.filter((s) => !s.conflicted && s.staged !== " ");
  const unstaged = statuses.filter(
    (s) => !s.conflicted && (s.unstaged === "M" || s.unstaged === "D"),
  );
  const untracked = statuses.filter((s) => !s.conflicted && s.unstaged === "?");
  const ignored = statuses.filter((s) => !s.conflicted && s.unstaged === "!");

  if (unmerged.length > 0) {
    out.push(line("", "default"), line("Unmerged paths:", "error"));
    for (const s of unmerged) {
      out.push(line(`  both modified:   ${s.path}`, "error"));
    }
  }

  if (staged.length > 0) {
    out.push(line("", "default"), line("Changes to be committed:", "success"));
    for (const s of staged) {
      const label = s.staged === "A" ? "new file:" : s.staged === "D" ? "deleted: " : "modified:";
      out.push(line(`  ${label}   ${s.path}`, "success"));
    }
  }

  if (unstaged.length > 0) {
    out.push(line("", "default"), line("Changes not staged for commit:", "warning"));
    for (const s of unstaged) {
      const label = s.unstaged === "D" ? "deleted: " : "modified:";
      out.push(line(`  ${label}   ${s.path}`, "warning"));
    }
  }

  if (untracked.length > 0) {
    out.push(line("", "default"), line("Untracked files:", "muted"));
    for (const s of untracked) {
      out.push(line(`  ${s.path}`, "warning"));
    }
  }

  if (ignored.length > 0) {
    out.push(line("", "default"), line("Ignored files:", "muted"));
    for (const s of ignored) {
      out.push(line(`  ${s.path}`, "muted"));
    }
  }

  if (statuses.length === 0) {
    out.push(line("nothing to commit, working tree clean", "success"));
  }

  return ok(state, out);
}

function collectLogCommits(
  state: RepoState,
  parsed: ParsedCommand,
): CommitNode[] | { error: string } {
  const showAll = getFlagBool(parsed, "all");
  const firstParent = getFlagBool(parsed, "first-parent");

  let includeHashes: Set<string>;
  let excludeHashes = new Set<string>();

  const revArg = parsed.args[0];
  if (showAll) {
    includeHashes = new Set<string>();
    for (const root of getAllReferencedRoots(state)) {
      for (const h of getAncestorsSet(state, root)) {
        includeHashes.add(h);
      }
    }
  } else if (revArg?.includes("...")) {
    const [leftExpr, rightExpr] = revArg.split("...");
    const left = resolveRevision(state, leftExpr || "HEAD");
    const right = resolveRevision(state, rightExpr || "HEAD");
    if (!left || !right) {
      return { error: `fatal: ambiguous argument '${revArg}': unknown revision` };
    }
    const leftSet = getAncestorsSet(state, left);
    const rightSet = getAncestorsSet(state, right);
    includeHashes = new Set<string>();
    for (const h of leftSet) {
      if (!rightSet.has(h)) includeHashes.add(h);
    }
    for (const h of rightSet) {
      if (!leftSet.has(h)) includeHashes.add(h);
    }
  } else if (revArg?.includes("..")) {
    const [leftExpr, rightExpr] = revArg.split("..");
    const left = resolveRevision(state, leftExpr || "HEAD");
    const right = resolveRevision(state, rightExpr || "HEAD");
    if (!left || !right) {
      return { error: `fatal: ambiguous argument '${revArg}': unknown revision` };
    }
    includeHashes = getAncestorsSet(state, right);
    excludeHashes = getAncestorsSet(state, left);
  } else {
    const target = revArg ? resolveRevision(state, revArg) : getHeadCommitHash(state);
    if (!target) {
      return { error: `fatal: ambiguous argument '${revArg ?? "HEAD"}': unknown revision` };
    }
    if (firstParent) {
      includeHashes = new Set<string>();
      let curr: string | null = target;
      while (curr && !includeHashes.has(curr)) {
        includeHashes.add(curr);
        curr = state.commits[curr]?.parents[0] ?? null;
      }
    } else {
      includeHashes = getAncestorsSet(state, target);
    }
  }

  let list: CommitNode[] = [];
  for (const hash of includeHashes) {
    if (excludeHashes.has(hash)) continue;
    const node = state.commits[hash];
    if (node) list.push(node);
  }

  list.sort((a, b) => b.timestamp - a.timestamp);

  const onlyMerges = getFlagBool(parsed, "merges");
  const noMerges = getFlagBool(parsed, "no-merges");
  const authorFilter = getFlagString(parsed, "author")?.toLowerCase();
  const grepFilter = getFlagString(parsed, "grep")?.toLowerCase();
  const pickaxeString = getFlagString(parsed, "pickaxe-string");
  const pickaxeRegexStr = getFlagString(parsed, "pickaxe-regex");
  const pathFilters = parsed.pathspecs;

  const pickaxeRegex = pickaxeRegexStr ? compileSafeRegex(pickaxeRegexStr) : null;
  if (pickaxeRegexStr && !pickaxeRegex) {
    return { error: `fatal: invalid or overly complex regex for -G: '${pickaxeRegexStr}'` };
  }

  list = list.filter((commit) => {
    if (onlyMerges && commit.parents.length < 2) return false;
    if (noMerges && commit.parents.length > 1) return false;
    if (authorFilter && !commit.author.toLowerCase().includes(authorFilter)) return false;
    if (grepFilter && !commit.message.toLowerCase().includes(grepFilter)) return false;

    const parentTree = commit.parents[0] ? (state.commits[commit.parents[0]]?.tree ?? {}) : {};
    const changedPaths = getChangedPaths(parentTree, commit.tree);

    if (pathFilters.length > 0 && !changedPaths.some((p) => matchesPathspec(p, pathFilters))) {
      return false;
    }

    if (pickaxeString) {
      let touched = false;
      for (const path of changedPaths) {
        const beforeCount = countOccurrences(parentTree[path] ?? "", pickaxeString);
        const afterCount = countOccurrences(commit.tree[path] ?? "", pickaxeString);
        if (beforeCount !== afterCount) {
          touched = true;
          break;
        }
      }
      if (!touched) return false;
    }

    if (pickaxeRegex) {
      let matched = false;
      for (const path of changedPaths) {
        const ops = diffLines(parentTree[path] ?? "", commit.tree[path] ?? "");
        if (ops.some((op) => op.kind !== "context" && pickaxeRegex.test(op.text))) {
          matched = true;
          break;
        }
      }
      if (!matched) return false;
    }

    return true;
  });

  const maxCountRaw = getFlagString(parsed, "max-count");
  if (maxCountRaw) {
    const limit = Number.parseInt(maxCountRaw, 10);
    if (!Number.isNaN(limit) && limit >= 0) {
      list = list.slice(0, limit);
    }
  }

  return list;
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
  const paths = new Set<string>([...Object.keys(oldTree), ...Object.keys(newTree)]);
  return [...paths].filter((p) => oldTree[p] !== newTree[p]).sort();
}

function formatDiffLines(
  oldTree: Record<string, string>,
  newTree: Record<string, string>,
  options: {
    stat?: boolean;
    nameOnly?: boolean;
    nameStatus?: boolean;
    wordDiff?: boolean;
    pathspecs?: string[];
  },
): TerminalLine[] {
  const paths = getChangedPaths(oldTree, newTree).filter((p) =>
    matchesPathspec(p, options.pathspecs ?? []),
  );
  const out: TerminalLine[] = [];

  for (const path of paths) {
    const before = oldTree[path];
    const after = newTree[path];
    const statusLetter = before === undefined ? "A" : after === undefined ? "D" : "M";

    if (options.nameOnly) {
      out.push(line(path, "default"));
      continue;
    }
    if (options.nameStatus) {
      out.push(
        line(
          `${statusLetter}\t${path}`,
          statusLetter === "A" ? "diff-add" : statusLetter === "D" ? "diff-del" : "accent",
        ),
      );
      continue;
    }
    if (options.stat) {
      const ops = diffLines(before ?? "", after ?? "");
      const adds = ops.filter((o) => o.kind === "add").length;
      const dels = ops.filter((o) => o.kind === "del").length;
      const bar = "+".repeat(Math.min(adds, 20)) + "-".repeat(Math.min(dels, 20));
      out.push(line(` ${path.padEnd(30)} | ${String(adds + dels).padStart(3)} ${bar}`, "muted"));
      continue;
    }

    out.push(line(`diff --git a/${path} b/${path}`, "accent"));
    if (options.wordDiff) {
      for (const wordLine of formatWordDiff(before ?? "", after ?? "")) {
        out.push(
          line(
            wordLine,
            wordLine.includes("{+") ? "diff-add" : wordLine.includes("[-") ? "diff-del" : "default",
          ),
        );
      }
      continue;
    }

    const hunks = buildDiffHunks(before ?? "", after ?? "");
    for (const hunk of hunks) {
      out.push(line(hunk.header, "diff-hunk"));
      for (const l of hunk.lines) {
        if (l.kind === "add") {
          out.push(line(`+${l.text}`, "diff-add"));
        } else if (l.kind === "del") {
          out.push(line(`-${l.text}`, "diff-del"));
        } else {
          out.push(line(` ${l.text}`, "muted"));
        }
      }
    }
  }
  return out;
}

export function runLog(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const result = collectLogCommits(state, parsed);
  if (!Array.isArray(result)) {
    return err(state, result.error);
  }

  const oneline = getFlagBool(parsed, "oneline");
  const graph = getFlagBool(parsed, "graph");
  const stat = getFlagBool(parsed, "stat");
  const patch = getFlagBool(parsed, "patch");
  const customFormat = getFlagString(parsed, "format");
  const out: TerminalLine[] = [];

  for (let i = 0; i < result.length; i++) {
    const commit = result[i];
    if (!commit) continue;
    const refs = getDecorations(state, commit.hash);
    const refText = refs.length > 0 ? ` (${refs.join(", ")})` : "";
    const subject = commit.message.split("\n")[0] ?? "";
    const graphPrefix = graph ? (commit.parents.length > 1 ? "*\\ " : "* ") : "";

    if (customFormat) {
      const rendered = customFormat
        .replaceAll("%h", commit.hash)
        .replaceAll("%H", commit.hash)
        .replaceAll("%s", subject)
        .replaceAll("%an", commit.author)
        .replaceAll("%ae", commit.email)
        .replaceAll("%d", refText);
      out.push(line(`${graphPrefix}${rendered}`, "default"));
    } else if (oneline) {
      out.push(
        line(
          `${graphPrefix}${commit.hash}${refText} ${subject}`,
          refs.length > 0 ? "accent" : "default",
        ),
      );
    } else {
      out.push(line(`${graphPrefix}commit ${commit.hash}${refText}`, "accent"));
      if (commit.parents.length > 1) {
        out.push(line(`${graph ? "| " : ""}Merge: ${commit.parents.join(" ")}`, "muted"));
      }
      out.push(line(`${graph ? "| " : ""}Author: ${commit.author} <${commit.email}>`, "muted"));
      out.push(line("", "default"));
      for (const msgLine of commit.message.split("\n")) {
        out.push(line(`${graph ? "| " : ""}    ${msgLine}`, "default"));
      }
      out.push(line("", "default"));
    }

    if (stat || patch) {
      const parentTree = commit.parents[0] ? (state.commits[commit.parents[0]]?.tree ?? {}) : {};
      out.push(...formatDiffLines(parentTree, commit.tree, { stat: stat && !patch }));
    }
  }

  if (out.length === 0) {
    out.push(line("(no commits matched)", "muted"));
  }
  return ok(state, out);
}

export function runDiff(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const staged = getFlagBool(parsed, "staged");
  const stat = getFlagBool(parsed, "stat");
  const nameOnly = getFlagBool(parsed, "name-only");
  const nameStatus = getFlagBool(parsed, "name-status");
  const wordDiff = getFlagBool(parsed, "word-diff");
  const checkMarkers = getFlagBool(parsed, "check");

  const wt = getActiveWorktree(state);
  let oldTree: Record<string, string>;
  let newTree: Record<string, string>;

  if (parsed.args.length === 1 && parsed.args[0]?.includes("..")) {
    const expr = parsed.args[0];
    const separator = expr.includes("...") ? "..." : "..";
    const [aExpr, bExpr] = expr.split(separator);
    const aHash = resolveRevision(state, aExpr || "HEAD");
    const bHash = resolveRevision(state, bExpr || "HEAD");
    if (!aHash || !bHash) {
      return err(state, `fatal: bad revision '${expr}'`);
    }
    oldTree = state.commits[aHash]?.tree ?? {};
    newTree = state.commits[bHash]?.tree ?? {};
  } else if (parsed.args.length === 2) {
    const aHash = resolveRevision(state, parsed.args[0] ?? "");
    const bHash = resolveRevision(state, parsed.args[1] ?? "");
    if (!aHash || !bHash) {
      return err(state, "fatal: ambiguous revision argument");
    }
    oldTree = state.commits[aHash]?.tree ?? {};
    newTree = state.commits[bHash]?.tree ?? {};
  } else if (parsed.args.length === 1) {
    const revHash = resolveRevision(state, parsed.args[0] ?? "");
    if (!revHash) {
      return err(state, `fatal: bad revision '${parsed.args[0]}'`);
    }
    oldTree = state.commits[revHash]?.tree ?? {};
    newTree = staged ? treeFromIndex(wt.index) : wt.workingTree;
  } else if (staged) {
    oldTree = getHeadTree(state);
    newTree = treeFromIndex(wt.index);
  } else {
    oldTree = treeFromIndex(wt.index);
    newTree = wt.workingTree;
  }

  if (checkMarkers) {
    const issues: TerminalLine[] = [];
    for (const path of Object.keys(newTree).sort()) {
      const content = newTree[path] ?? "";
      const lines = splitLines(content);
      lines.forEach((txt, idx) => {
        if (txt.startsWith("<<<<<<<") || txt.startsWith("=======") || txt.startsWith(">>>>>>>")) {
          issues.push(line(`${path}:${idx + 1}: leftover conflict marker`, "error"));
        }
      });
    }
    if (issues.length > 0) {
      return { nextState: state, lines: issues, exitCode: 2, events: [] };
    }
    return ok(state, [line("No conflict markers or whitespace issues detected.", "success")]);
  }

  const lines = formatDiffLines(oldTree, newTree, {
    stat,
    nameOnly,
    nameStatus,
    wordDiff,
    pathspecs: parsed.pathspecs,
  });
  return ok(state, lines.length > 0 ? lines : [line("(no differences)", "muted")]);
}

export function runShow(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const target = parsed.args[0] ?? "HEAD";
  const colonIdx = target.indexOf(":");
  if (colonIdx > 0 && !target.startsWith(":/")) {
    const revPart = target.slice(0, colonIdx);
    const filePart = safePath(target.slice(colonIdx + 1));
    const hash = resolveRevision(state, revPart);
    if (!hash || !filePart) {
      return err(state, `fatal: invalid object name '${target}'`);
    }
    const content = state.commits[hash]?.tree[filePart];
    if (content === undefined) {
      return err(state, `fatal: path '${filePart}' does not exist in '${revPart}'`);
    }
    return ok(
      state,
      splitLines(content).map((txt) => line(txt, "default")),
    );
  }

  const hash = resolveRevision(state, target);
  if (!hash) {
    return err(state, `fatal: bad object ${target}`);
  }
  const commit = state.commits[hash];
  if (!commit) {
    return err(state, `fatal: bad object ${target}`);
  }

  const parentTree = commit.parents[0] ? (state.commits[commit.parents[0]]?.tree ?? {}) : {};
  const out: TerminalLine[] = [];
  const tag = state.tags[target];
  if (tag?.annotated) {
    out.push(line(`tag ${tag.name}`, "warning"));
    out.push(line(`Tagger: ${tag.tagger ?? "Heavig Release Bot"}`, "muted"));
    if (tag.message) {
      out.push(line("", "default"), line(tag.message, "default"), line("", "default"));
    }
  }
  out.push(line(`commit ${commit.hash}`, "accent"));
  out.push(line(`Author: ${commit.author} <${commit.email}>`, "muted"));
  out.push(line("", "default"));
  for (const msgLine of commit.message.split("\n")) {
    out.push(line(`    ${msgLine}`, "default"));
  }
  out.push(line("", "default"));
  out.push(
    ...formatDiffLines(parentTree, commit.tree, {
      stat: getFlagBool(parsed, "stat"),
      nameOnly: getFlagBool(parsed, "name-only"),
    }),
  );
  return ok(state, out);
}

export function runBlame(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const showEmail = getFlagBool(parsed, "show-email");
  const rangeFlag = getFlagString(parsed, "lines");
  let revHash = getHeadCommitHash(state);
  let rawFile = parsed.pathspecs[0] ?? parsed.args[0];

  if (parsed.args.length >= 2) {
    const candidateRev = resolveRevision(state, parsed.args[0] ?? "");
    if (candidateRev) {
      revHash = candidateRev;
      rawFile = parsed.args[1];
    }
  }

  const filePath = rawFile ? safePath(rawFile) : null;
  if (!filePath || !revHash) {
    return err(state, "usage: git blame [-L <start>,<end>] [-e] [<rev>] [--] <file>");
  }

  const targetCommit = state.commits[revHash];
  const content = targetCommit?.tree[filePath];
  if (content === undefined) {
    return err(state, `fatal: no such path '${filePath}' in ${revHash}`);
  }

  const history: CommitNode[] = [];
  let curr: string | null = revHash;
  const seen = new Set<string>();
  while (curr && !seen.has(curr)) {
    seen.add(curr);
    const node: CommitNode | undefined = state.commits[curr];
    if (!node) break;
    history.push(node);
    curr = node.parents[0] ?? null;
  }
  history.reverse();

  const fileLines = splitLines(content);
  let startLine = 1;
  let endLine = fileLines.length;
  if (rangeFlag) {
    const [s, e] = rangeFlag.split(",").map((n) => Number.parseInt(n, 10));
    if (s && !Number.isNaN(s)) startLine = Math.max(1, s);
    if (e && !Number.isNaN(e)) endLine = Math.min(fileLines.length, e);
  }

  const out: TerminalLine[] = [];
  for (let idx = startLine - 1; idx < endLine; idx++) {
    const txt = fileLines[idx] ?? "";
    let blameCommit = targetCommit;
    for (const c of history) {
      const cLines = splitLines(c.tree[filePath] ?? "");
      if (cLines.includes(txt)) {
        blameCommit = c;
        break;
      }
    }
    const who = showEmail ? `<${blameCommit?.email ?? ""}>` : (blameCommit?.author ?? "Unknown");
    out.push(
      line(
        `${blameCommit?.hash ?? "0000000"} (${who.padEnd(18)} ${String(idx + 1).padStart(3)}) ${txt}`,
        "default",
      ),
    );
  }
  return ok(state, out);
}

export function runGrep(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const pattern = parsed.args[0];
  if (!pattern) {
    return err(state, "usage: git grep [-n] [-i] [-c] [-l] <pattern> [<rev>]");
  }
  const ignoreCase = getFlagBool(parsed, "ignore-case");
  const lineNumber = getFlagBool(parsed, "line-number");
  const countOnly = getFlagBool(parsed, "count");
  const filesOnly = getFlagBool(parsed, "files-with-matches");

  const regex = compileSafeRegex(pattern, ignoreCase ? "i" : "");
  if (!regex) {
    return err(state, `fatal: invalid or unsafe regex pattern '${pattern}'`);
  }

  const revArg = parsed.args[1];
  let tree: Record<string, string>;
  let prefix = "";
  if (revArg) {
    const hash = resolveRevision(state, revArg);
    if (!hash) {
      return err(state, `fatal: bad revision '${revArg}'`);
    }
    tree = state.commits[hash]?.tree ?? {};
    prefix = `${revArg}:`;
  } else {
    tree = getActiveWorktree(state).workingTree;
  }

  const out: TerminalLine[] = [];
  for (const path of Object.keys(tree).sort()) {
    if (!matchesPathspec(path, parsed.pathspecs)) continue;
    const lines = splitLines(tree[path] ?? "");
    const hits: Array<{ num: number; text: string }> = [];
    lines.forEach((txt, i) => {
      if (regex.test(txt)) {
        hits.push({ num: i + 1, text: txt });
      }
    });
    if (hits.length === 0) continue;
    if (filesOnly) {
      out.push(line(`${prefix}${path}`, "accent"));
    } else if (countOnly) {
      out.push(line(`${prefix}${path}:${hits.length}`, "accent"));
    } else {
      for (const hit of hits) {
        const loc = lineNumber ? `${prefix}${path}:${hit.num}:` : `${prefix}${path}:`;
        out.push(line(`${loc}${hit.text}`, "default"));
      }
    }
  }

  if (out.length === 0) {
    return { nextState: state, lines: [], exitCode: 1, events: [] };
  }
  return ok(state, out);
}

export function runShortlog(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const summary = getFlagBool(parsed, "summary");
  const numbered = getFlagBool(parsed, "numbered");
  const showEmail = getFlagBool(parsed, "email");
  const commits = collectLogCommits(state, parsed);
  if (!Array.isArray(commits)) {
    return err(state, commits.error);
  }

  const groups = new Map<string, CommitNode[]>();
  for (const commit of commits) {
    const key = showEmail ? `${commit.author} <${commit.email}>` : commit.author;
    const list = groups.get(key) ?? [];
    list.push(commit);
    groups.set(key, list);
  }

  const entries = [...groups.entries()].sort((a, b) =>
    numbered ? b[1].length - a[1].length : a[0].localeCompare(b[0]),
  );

  const out: TerminalLine[] = [];
  for (const [author, list] of entries) {
    if (summary) {
      out.push(line(`${String(list.length).padStart(6)}\t${author}`, "default"));
    } else {
      out.push(line(`${author} (${list.length}):`, "accent"));
      for (const c of list) {
        out.push(line(`      ${c.message.split("\n")[0] ?? ""}`, "muted"));
      }
    }
  }
  return ok(state, out);
}

export function runRevParse(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (getFlagBool(parsed, "show-toplevel")) {
    return ok(state, [line(getActiveWorktree(state).path, "default")]);
  }
  const abbrev = getFlagBool(parsed, "abbrev-ref");
  const target = parsed.args[0] ?? "HEAD";
  if (abbrev && target === "HEAD") {
    const wt = getActiveWorktree(state);
    return ok(state, [line(wt.head.type === "branch" ? wt.head.name : "HEAD", "default")]);
  }
  const hash = resolveRevision(state, target);
  if (!hash) {
    return err(state, `fatal: ambiguous argument '${target}': unknown revision`);
  }
  return ok(state, [line(hash, "default")]);
}

export function runCatFile(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const showType = getFlagBool(parsed, "type");
  const showPretty = getFlagBool(parsed, "pretty");
  const showSize = getFlagBool(parsed, "size");
  const target = parsed.args[0];
  if (!target) {
    return err(state, "usage: git cat-file (-t | -p | -s) <object>");
  }

  const colonIdx = target.indexOf(":");
  if (colonIdx > 0) {
    const hash = resolveRevision(state, target.slice(0, colonIdx));
    const file = safePath(target.slice(colonIdx + 1));
    const content = hash && file ? state.commits[hash]?.tree[file] : undefined;
    if (content === undefined) return err(state, `fatal: Not a valid object name ${target}`);
    if (showType) return ok(state, [line("blob", "default")]);
    if (showSize) return ok(state, [line(String(content.length), "default")]);
    return ok(
      state,
      splitLines(content).map((txt) => line(txt, "default")),
    );
  }

  const hash = resolveRevision(state, target);
  const commit = hash ? state.commits[hash] : undefined;
  if (!commit) {
    return err(state, `fatal: Not a valid object name ${target}`);
  }
  if (showType) return ok(state, [line("commit", "default")]);
  const rendered = [
    `tree ${commit.hash}t`,
    ...commit.parents.map((p) => `parent ${p}`),
    `author ${commit.author} <${commit.email}> ${commit.timestamp} +0000`,
    "",
    commit.message,
  ];
  if (showSize) {
    return ok(state, [line(String(rendered.join("\n").length), "default")]);
  }
  if (showPretty) {
    return ok(
      state,
      rendered.map((txt) => line(txt, "default")),
    );
  }
  return err(state, "usage: git cat-file (-t | -p | -s) <object>");
}
