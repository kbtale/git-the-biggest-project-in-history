import { GIT_COMMAND_CATALOG } from "../flag-catalog";
import { getFlagBool, type ParsedCommand } from "../parser";
import { cloneRepoState, getActiveWorktree, getHeadCommitHash, safePath } from "../repo-helpers";
import type { ExecutionResult, RepoState, TerminalLine } from "../types";

function line(text: string, tone: TerminalLine["tone"] = "default"): TerminalLine {
  return { text, tone };
}

function err(state: RepoState, text: string): ExecutionResult {
  return { nextState: state, lines: [line(text, "error")], exitCode: 1, events: [] };
}

export function runShellCommand(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const cmd = parsed.program;

  if (cmd === "clear") {
    return {
      nextState: state,
      lines: [],
      exitCode: 0,
      events: [],
      uiAction: { type: "clear-terminal" },
    };
  }

  if (cmd === "pwd") {
    return {
      nextState: state,
      lines: [line(getActiveWorktree(state).path, "default")],
      exitCode: 0,
      events: [],
    };
  }

  if (cmd === "ls") {
    const wt = getActiveWorktree(state);
    const showAll = getFlagBool(parsed, "a");
    const files = Object.keys(wt.workingTree)
      .filter((f) => showAll || !f.startsWith("."))
      .sort();
    return {
      nextState: state,
      lines:
        files.length > 0
          ? [line(files.join("  "), "default")]
          : [line("(empty workspace)", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  if (cmd === "cat") {
    const file = parsed.args[0] ? safePath(parsed.args[0]) : null;
    if (!file) return err(state, "usage: cat <file>");
    const content = getActiveWorktree(state).workingTree[file];
    if (content === undefined) return err(state, `cat: ${file}: No such file`);
    return {
      nextState: state,
      lines: content
        .replaceAll("\r\n", "\n")
        .split("\n")
        .map((t) => line(t, "default")),
      exitCode: 0,
      events: [],
    };
  }

  if (cmd === "touch") {
    const file = parsed.args[0] ? safePath(parsed.args[0]) : null;
    if (!file) return err(state, "usage: touch <file>");
    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    if (wt.workingTree[file] === undefined) {
      wt.workingTree[file] = "";
    }
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  if (cmd === "rm") {
    const file = parsed.args[0] ? safePath(parsed.args[0]) : null;
    if (!file) return err(state, "usage: rm <file>");
    const next = cloneRepoState(state);
    const wt = getActiveWorktree(next);
    if (wt.workingTree[file] === undefined) {
      return err(state, `rm: cannot remove '${file}': No such file`);
    }
    delete wt.workingTree[file];
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  if (cmd === "echo") {
    const gtIdx = parsed.args.indexOf(">");
    const appendIdx = parsed.args.indexOf(">>");
    const opIdx = gtIdx !== -1 ? gtIdx : appendIdx;
    if (opIdx !== -1 && parsed.args[opIdx + 1]) {
      const target = safePath(parsed.args[opIdx + 1] ?? "");
      if (!target) return err(state, "echo: invalid target file path");
      const text = `${parsed.args.slice(0, opIdx).join(" ")}\n`;
      const next = cloneRepoState(state);
      const wt = getActiveWorktree(next);
      wt.workingTree[target] = appendIdx !== -1 ? `${wt.workingTree[target] ?? ""}${text}` : text;
      return { nextState: next, lines: [], exitCode: 0, events: [] };
    }
    return {
      nextState: state,
      lines: [line(parsed.args.join(" "), "default")],
      exitCode: 0,
      events: [],
    };
  }

  if (cmd === "cd") {
    const dest = parsed.args[0];
    if (!dest) return err(state, "usage: cd <worktree-path>");
    const normalizedDest = dest.replaceAll("\\", "/").replace(/\/$/, "");
    const match = Object.values(state.worktrees).find(
      (w) =>
        w.path === normalizedDest ||
        w.path.endsWith(`/${normalizedDest.replace(/^\.\.\//, "")}`) ||
        (normalizedDest === "-" && w.id !== state.activeWorktreeId),
    );
    if (!match) {
      return err(state, `cd: no such worktree directory: ${dest}`);
    }
    const next = cloneRepoState(state);
    next.activeWorktreeId = match.id;
    return {
      nextState: next,
      lines: [line(`Switched active directory to ${match.path}`, "accent")],
      exitCode: 0,
      events: [],
    };
  }

  if (cmd === "resolve") {
    const file = parsed.args[0] ? safePath(parsed.args[0]) : null;
    if (!file) return err(state, "usage: resolve <file> (--ours | --theirs | --both)");
    const wt = getActiveWorktree(state);
    const idxEntry = wt.index[file];
    if (idxEntry?.mode !== "conflict") {
      return err(state, `resolve: '${file}' is not currently in a conflicted state`);
    }
    const ours = getFlagBool(parsed, "ours");
    const theirs = getFlagBool(parsed, "theirs");
    const both = getFlagBool(parsed, "both");
    if (!ours && !theirs && !both) {
      return {
        nextState: state,
        lines: [line(`Opening Conflict Resolver for '${file}'...`, "accent")],
        exitCode: 0,
        events: [],
        uiAction: { type: "open-conflict-resolver", paths: [file] },
      };
    }
    const resolvedContent = ours
      ? (idxEntry.ours ?? "")
      : theirs
        ? (idxEntry.theirs ?? "")
        : `${idxEntry.ours ?? ""}${idxEntry.ours?.endsWith("\n") ? "" : "\n"}${idxEntry.theirs ?? ""}`;
    return applyConflictResolution(state, file, resolvedContent);
  }

  if (cmd === "test" || (cmd === "npm" && parsed.args[0] === "test")) {
    const headHash = getHeadCommitHash(state);
    const commit = headHash ? state.commits[headHash] : undefined;
    if (!commit) {
      return err(state, "test: no commit checked out");
    }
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
      return {
        nextState: state,
        lines: [
          line(`FAIL providence-365 benchmark @ ${commit.hash}`, "error"),
          line("  AssertionError: checkout_latency_ms = 4820ms (budget <= 250ms)", "error"),
        ],
        exitCode: 1,
        events: [],
      };
    }
    return {
      nextState: state,
      lines: [
        line(`PASS providence-365 benchmark @ ${commit.hash}`, "success"),
        line("  All 42 alignment assertions passed (latency 118ms)", "muted"),
      ],
      exitCode: 0,
      events: [],
    };
  }

  if (cmd === "help") {
    const lines: TerminalLine[] = [
      line("Heavig Corp Sub-Basement B Terminal - Available Commands:", "accent"),
      line(`  Git:     ${GIT_COMMAND_CATALOG.map((c) => c.name).join(", ")}`, "default"),
      line("  Help:    git <command> --help  (shows every flag, alias, and example)", "muted"),
      line(
        "  Shell:   ls, cat <file>, echo <txt> > <file>, touch, rm, cd <worktree>, pwd, test, resolve <file>, clear",
        "muted",
      ),
    ];
    return { nextState: state, lines, exitCode: 0, events: [] };
  }

  return err(state, `sh: command not found: ${cmd}`);
}

export function applyConflictResolution(
  state: RepoState,
  path: string,
  resolvedContent: string,
): ExecutionResult {
  const cleanPath = safePath(path);
  if (!cleanPath) {
    return err(state, `resolve: invalid path '${path}'`);
  }
  const next = cloneRepoState(state);
  const wt = getActiveWorktree(next);
  const idxEntry = wt.index[cleanPath];
  if (idxEntry?.mode !== "conflict") {
    return err(state, `resolve: '${cleanPath}' has no unresolved conflict`);
  }
  wt.workingTree[cleanPath] = resolvedContent;
  return {
    nextState: next,
    lines: [
      line(`Wrote resolved content to '${cleanPath}'.`, "success"),
      line(`Next: stage with 'git add ${cleanPath}' and continue your commit/rebase.`, "muted"),
    ],
    exitCode: 0,
    events: [],
  };
}
