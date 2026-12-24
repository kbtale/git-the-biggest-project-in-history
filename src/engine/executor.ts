import { runBisect, runFilterRepo, runRerere, runWorktree } from "./commands/advanced";
import {
  runBranch,
  runCherryPick,
  runMerge,
  runRevert,
  runSwitchOrCheckout,
  runTag,
} from "./commands/branching";
import { applyInteractiveRebasePlan, runRebase, runReflog, runReset } from "./commands/history";
import {
  runBlame,
  runCatFile,
  runDiff,
  runGrep,
  runLog,
  runRevParse,
  runShortlog,
  runShow,
  runStatus,
} from "./commands/inspect";
import { runConfig, runFetch, runPull, runPush, runRemote } from "./commands/remotes";
import { err, line, ok } from "./commands/shared";
import { applyConflictResolution, runShellCommand } from "./commands/shell";
import {
  applyPatchHunkSelection,
  runAdd,
  runClean,
  runCommit,
  runMv,
  runRestore,
  runRm,
  runStash,
} from "./commands/staging";
import { formatCommandHelp, GIT_COMMAND_CATALOG, getCommandSpec } from "./flag-catalog";
import { getFlagBool, type ParsedCommand, parseCommandLine, tokenizeShellInput } from "./parser";
import { getActiveWorktree } from "./repo-helpers";
import type { ExecutionResult, RepoState } from "./types";

type CommandHandler = (state: RepoState, parsed: ParsedCommand) => ExecutionResult;

const COMMAND_HANDLERS: Record<string, CommandHandler> = {
  status: runStatus,
  log: runLog,
  diff: runDiff,
  show: runShow,
  blame: runBlame,
  grep: runGrep,
  shortlog: runShortlog,
  "rev-parse": runRevParse,
  "cat-file": runCatFile,
  add: runAdd,
  commit: runCommit,
  rm: runRm,
  mv: runMv,
  restore: runRestore,
  clean: runClean,
  stash: runStash,
  branch: runBranch,
  switch: (s, p) => runSwitchOrCheckout(s, p, true),
  checkout: (s, p) => runSwitchOrCheckout(s, p, false),
  merge: runMerge,
  tag: runTag,
  "cherry-pick": runCherryPick,
  revert: runRevert,
  reset: runReset,
  rebase: runRebase,
  reflog: runReflog,
  bisect: runBisect,
  worktree: runWorktree,
  rerere: runRerere,
  "filter-repo": runFilterRepo,
  remote: runRemote,
  fetch: runFetch,
  pull: runPull,
  push: runPush,
  config: runConfig,
};

export function executeCommand(state: RepoState, rawInput: string): ExecutionResult {
  const parsed = parseCommandLine(rawInput);
  if (!parsed) return ok(state);
  if (parsed.program !== "git") return runShellCommand(state, parsed);
  if (getFlagBool(parsed, "version") && !parsed.subcommand) {
    return ok(state, [line("git version 2.49.0 (Heavig Corp Sub-Basement Edition)", "muted")]);
  }
  if (!parsed.subcommand) {
    return ok(state, [
      line("usage: git <command> [<args>]", "accent"),
      line(
        "Run 'git <command> --help' for all flags and examples, or 'help' for workspace utilities.",
        "muted",
      ),
    ]);
  }
  if (getFlagBool(parsed, "help") || getFlagBool(parsed, "h")) {
    const spec = getCommandSpec(parsed.subcommand);
    if (spec) {
      return ok(
        state,
        formatCommandHelp(spec).map((t) => line(t, t.startsWith("usage:") ? "accent" : "default")),
      );
    }
  }
  const handler = COMMAND_HANDLERS[parsed.subcommand];
  if (handler) return handler(state, parsed);

  const suggestion = findClosestCommand(parsed.subcommand);
  return err(
    state,
    `git: '${parsed.subcommand}' is not a git command. See 'git --help'.`,
    suggestion ? `Typo spotted - try 'git ${suggestion}'.` : undefined,
    {
      lines: [
        line(`git: '${parsed.subcommand}' is not a git command. See 'git --help'.`, "error"),
        ...(suggestion ? [line(`The most similar command is:\n\t${suggestion}`, "muted")] : []),
      ],
    },
  );
}

function findClosestCommand(input: string): string | null {
  let best: { name: string; score: number } | null = null;
  for (const spec of GIT_COMMAND_CATALOG) {
    const dist = levenshtein(input, spec.name);
    if (dist <= 2 && (!best || dist < best.score)) best = { name: spec.name, score: dist };
  }
  return best?.name ?? null;
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min((prev[j] ?? 0) + 1, (curr[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = curr;
  }
  return prev[b.length] ?? 99;
}

export interface AutocompleteSuggestion {
  value: string;
  description: string;
  kind: "command" | "flag" | "branch" | "tag" | "file" | "commit";
}

function collectRefSuggestions(state: RepoState, prefix: string): AutocompleteSuggestion[] {
  const out: AutocompleteSuggestion[] = [];
  const push = (values: string[], description: string, kind: AutocompleteSuggestion["kind"]) => {
    for (const value of values.sort()) {
      if (value.startsWith(prefix)) out.push({ value, description, kind });
    }
  };
  push(Object.keys(state.branches), "Local branch", "branch");
  const remotes = Object.entries(state.remotes).flatMap(([r, info]) =>
    Object.keys(info.tracking).map((b) => `${r}/${b}`),
  );
  push(remotes, "Remote tracking branch", "branch");
  push(Object.keys(state.tags), "Tag", "tag");
  push(Object.keys(getActiveWorktree(state).workingTree), "Workspace file", "file");
  return out;
}

function collectFlagSuggestions(subcommand: string, prefix: string): AutocompleteSuggestion[] {
  const spec = getCommandSpec(subcommand);
  if (!spec || (!prefix.startsWith("-") && prefix !== "")) return [];
  const out: AutocompleteSuggestion[] = [];
  for (const flag of spec.flags) {
    const val = prefix
      ? flag.aliases.find((a) => a.startsWith(prefix))
      : (flag.aliases[flag.aliases.length - 1] ?? `--${flag.canonical}`);
    if (val) out.push({ value: val, description: flag.description, kind: "flag" });
  }
  return out;
}

const TRAILING_SPACE_RE = /\s$/;

export function getAutocompleteSuggestions(
  state: RepoState,
  rawInput: string,
): AutocompleteSuggestion[] {
  const endsWithSpace = TRAILING_SPACE_RE.test(rawInput);
  const tokens = tokenizeShellInput(rawInput.trim());
  if (tokens.length === 0) {
    return [
      { value: "git", description: "Git CLI", kind: "command" },
      { value: "help", description: "List commands", kind: "command" },
      { value: "ls", description: "List workspace files", kind: "command" },
    ];
  }
  const current = endsWithSpace ? "" : (tokens[tokens.length - 1] ?? "");
  if (tokens[0] !== "git") {
    return Object.keys(getActiveWorktree(state).workingTree)
      .filter((f) => f.startsWith(current))
      .slice(0, 10)
      .map((value) => ({ value, description: "Workspace file", kind: "file" }));
  }
  if (tokens.length === 1 && !endsWithSpace)
    return [{ value: "git", description: "Git CLI", kind: "command" }];
  if ((tokens.length === 1 && endsWithSpace) || (tokens.length === 2 && !endsWithSpace)) {
    return GIT_COMMAND_CATALOG.filter((c) => c.name.startsWith(current)).map((c) => ({
      value: c.name,
      description: c.summary,
      kind: "command",
    }));
  }
  const flags = collectFlagSuggestions(tokens[1] ?? "", current);
  const refs = current.startsWith("-") ? [] : collectRefSuggestions(state, current);
  return [...flags, ...refs].slice(0, 12);
}

export { applyConflictResolution, applyInteractiveRebasePlan, applyPatchHunkSelection };
