import { GIT_COMMAND_CATALOG } from "../flag-catalog";
import { getFlagBool, type ParsedCommand } from "../parser";
import { cloneRepoState, getActiveWorktree, getHeadCommitHash, safePath } from "../repo-helpers";
import type { ExecutionResult, RepoState } from "../types";
import { err, line, ok } from "./shared";

type ShellHandler = (state: RepoState, parsed: ParsedCommand) => ExecutionResult;

function runResolve(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const file = parsed.args[0] ? safePath(parsed.args[0]) : null;
  if (!file) return err(state, "usage: resolve <file> (--ours | --theirs | --both)");
  const idxEntry = getActiveWorktree(state).index[file];
  if (idxEntry?.mode !== "conflict")
    return err(state, `resolve: '${file}' is not currently in a conflicted state`);
  const ours = getFlagBool(parsed, "ours");
  const theirs = getFlagBool(parsed, "theirs");
  const both = getFlagBool(parsed, "both");
  if (!ours && !theirs && !both) {
    return ok(state, [line(`Opening Conflict Resolver for '${file}'...`, "accent")], [], {
      uiAction: { type: "open-conflict-resolver", paths: [file] },
    });
  }
  let resolved: string;
  if (ours) resolved = idxEntry.ours ?? "";
  else if (theirs) resolved = idxEntry.theirs ?? "";
  else
    resolved = `${idxEntry.ours ?? ""}${idxEntry.ours?.endsWith("\n") ? "" : "\n"}${idxEntry.theirs ?? ""}`;
  return applyConflictResolution(state, file, resolved);
}

function runTestSuite(state: RepoState): ExecutionResult {
  const headHash = getHeadCommitHash(state);
  const commit = headHash ? state.commits[headHash] : undefined;
  if (!commit) return err(state, "test: no commit checked out");
  if (commit.testStatus === "skip") {
    return {
      nextState: state,
      lines: [
        line(`BUILD BROKEN at ${commit.hash}: cannot evaluate test suite (exit 125)`, "warning"),
      ],
      exitCode: 125,
      events: [],
    };
  }
  if (commit.testStatus === "fail") {
    return err(state, "", undefined, {
      lines: [
        line(`FAIL providence-365 benchmark @ ${commit.hash}`, "error"),
        line("  AssertionError: checkout_latency_ms = 4820ms (budget <= 250ms)", "error"),
      ],
    });
  }
  return ok(state, [
    line(`PASS providence-365 benchmark @ ${commit.hash}`, "success"),
    line("  All 42 alignment assertions passed (latency 118ms)", "muted"),
  ]);
}

const SHELL_TRAILING_SLASH_RE = /\/$/;
const LEADING_PARENT_RE = /^\.\.\//;

const SHELL_HANDLERS: Record<string, ShellHandler> = {
  clear: (state) => ok(state, [], [], { uiAction: { type: "clear-terminal" } }),
  pwd: (state) => ok(state, [line(getActiveWorktree(state).path, "default")]),
  ls: (state, parsed) => {
    const showAll = getFlagBool(parsed, "a");
    const files = Object.keys(getActiveWorktree(state).workingTree)
      .filter((f) => showAll || !f.startsWith("."))
      .sort();
    return ok(state, [
      files.length > 0 ? line(files.join("  "), "default") : line("(empty workspace)", "muted"),
    ]);
  },
  cat: (state, parsed) => {
    const file = parsed.args[0] ? safePath(parsed.args[0]) : null;
    if (!file) return err(state, "usage: cat <file>");
    const content = getActiveWorktree(state).workingTree[file];
    return content === undefined
      ? err(state, `cat: ${file}: No such file`)
      : ok(
          state,
          content
            .replaceAll("\r\n", "\n")
            .split("\n")
            .map((t) => line(t, "default")),
        );
  },
  touch: (state, parsed) => {
    const file = parsed.args[0] ? safePath(parsed.args[0]) : null;
    if (!file) return err(state, "usage: touch <file>");
    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    if (wt.workingTree[file] === undefined) wt.workingTree[file] = "";
    return ok(next);
  },
  rm: (state, parsed) => {
    const file = parsed.args[0] ? safePath(parsed.args[0]) : null;
    if (!file) return err(state, "usage: rm <file>");
    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    if (wt.workingTree[file] === undefined)
      return err(state, `rm: cannot remove '${file}': No such file`);
    delete wt.workingTree[file];
    return ok(next);
  },
  echo: (state, parsed) => {
    const gtIdx = parsed.args.indexOf(">");
    const appendIdx = parsed.args.indexOf(">>");
    const opIdx = gtIdx !== -1 ? gtIdx : appendIdx;
    if (opIdx === -1 || !parsed.args[opIdx + 1])
      return ok(state, [line(parsed.args.join(" "), "default")]);
    const target = safePath(parsed.args[opIdx + 1] ?? "");
    if (!target) return err(state, "echo: invalid target file path");
    const text = `${parsed.args.slice(0, opIdx).join(" ")}\n`;
    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    wt.workingTree[target] = appendIdx !== -1 ? `${wt.workingTree[target] ?? ""}${text}` : text;
    return ok(next);
  },
  cd: (state, parsed) => {
    const dest = parsed.args[0];
    if (!dest) return err(state, "usage: cd <worktree-path>");
    const norm = dest.replaceAll("\\", "/").replace(SHELL_TRAILING_SLASH_RE, "");
    const match = Object.values(state.worktrees).find(
      (w) =>
        w.path === norm ||
        w.path.endsWith(`/${norm.replace(LEADING_PARENT_RE, "")}`) ||
        (norm === "-" && w.id !== state.activeWorktreeId),
    );
    if (!match) return err(state, `cd: no such worktree directory: ${dest}`);
    const next = cloneRepoState(state);
    next.activeWorktreeId = match.id;
    return ok(next, [line(`Switched active directory to ${match.path}`, "accent")]);
  },
  resolve: runResolve,
  test: (state) => runTestSuite(state),
  help: (state) =>
    ok(state, [
      line("Heavig Corp Sub-Basement B Terminal - Available Commands:", "accent"),
      line(`  Git:     ${GIT_COMMAND_CATALOG.map((c) => c.name).join(", ")}`, "default"),
      line("  Help:    git <command> --help  (shows every flag, alias, and example)", "muted"),
      line(
        "  Shell:   ls, cat <file>, echo <txt> > <file>, touch, rm, cd <worktree>, pwd, test, resolve <file>, clear",
        "muted",
      ),
    ]),
};

export function runShellCommand(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (parsed.program === "npm" && parsed.args[0] === "test") return runTestSuite(state);
  const handler = SHELL_HANDLERS[parsed.program];
  return handler ? handler(state, parsed) : err(state, `sh: command not found: ${parsed.program}`);
}

export function applyConflictResolution(
  state: RepoState,
  path: string,
  resolvedContent: string,
): ExecutionResult {
  const cleanPath = safePath(path);
  if (!cleanPath) return err(state, `resolve: invalid path '${path}'`);
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  if (wt.index[cleanPath]?.mode !== "conflict")
    return err(state, `resolve: '${cleanPath}' has no unresolved conflict`);
  wt.workingTree[cleanPath] = resolvedContent;
  return ok(next, [
    line(`Wrote resolved content to '${cleanPath}'.`, "success"),
    line(`Next: stage with 'git add ${cleanPath}' and continue your commit/rebase.`, "muted"),
  ]);
}
