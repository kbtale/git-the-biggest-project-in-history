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
import type { ExecutionResult, RepoState, TerminalLine } from "./types";

export type AdvancedCommandHandler = (state: RepoState, parsed: ParsedCommand) => ExecutionResult;

const advancedHandlers = new Map<string, AdvancedCommandHandler>();

export function registerAdvancedCommand(name: string, handler: AdvancedCommandHandler): void {
  advancedHandlers.set(name, handler);
}

function line(text: string, tone: TerminalLine["tone"] = "default"): TerminalLine {
  return { text, tone };
}

export function executeCommand(state: RepoState, rawInput: string): ExecutionResult {
  const parsed = parseCommandLine(rawInput);
  if (!parsed) {
    return { nextState: state, lines: [], exitCode: 0, events: [] };
  }

  if (parsed.program !== "git") {
    return runShellCommand(state, parsed);
  }

  if (getFlagBool(parsed, "version") && !parsed.subcommand) {
    return {
      nextState: state,
      lines: [line("git version 2.49.0 (Heavig Corp Sub-Basement Edition)", "muted")],
      exitCode: 0,
      events: [],
    };
  }

  if (!parsed.subcommand || (getFlagBool(parsed, "help") && !parsed.subcommand)) {
    return {
      nextState: state,
      lines: [
        line("usage: git <command> [<args>]", "accent"),
        line(
          "Run 'git <command> --help' for all flags and examples, or 'help' for workspace utilities.",
          "muted",
        ),
      ],
      exitCode: 0,
      events: [],
    };
  }

  if (getFlagBool(parsed, "help") || getFlagBool(parsed, "h")) {
    const spec = getCommandSpec(parsed.subcommand);
    if (spec) {
      return {
        nextState: state,
        lines: formatCommandHelp(spec).map((t) =>
          line(t, t.startsWith("usage:") ? "accent" : "default"),
        ),
        exitCode: 0,
        events: [],
      };
    }
  }

  switch (parsed.subcommand) {
    case "status":
      return runStatus(state, parsed);
    case "log":
      return runLog(state, parsed);
    case "diff":
      return runDiff(state, parsed);
    case "show":
      return runShow(state, parsed);
    case "blame":
      return runBlame(state, parsed);
    case "grep":
      return runGrep(state, parsed);
    case "shortlog":
      return runShortlog(state, parsed);
    case "rev-parse":
      return runRevParse(state, parsed);
    case "cat-file":
      return runCatFile(state, parsed);
    case "add":
      return runAdd(state, parsed);
    case "commit":
      return runCommit(state, parsed);
    case "rm":
      return runRm(state, parsed);
    case "mv":
      return runMv(state, parsed);
    case "restore":
      return runRestore(state, parsed);
    case "clean":
      return runClean(state, parsed);
    case "stash":
      return runStash(state, parsed);
    case "branch":
      return runBranch(state, parsed);
    case "switch":
      return runSwitchOrCheckout(state, parsed, true);
    case "checkout":
      return runSwitchOrCheckout(state, parsed, false);
    case "merge":
      return runMerge(state, parsed);
    case "tag":
      return runTag(state, parsed);
    case "cherry-pick":
      return runCherryPick(state, parsed);
    case "revert":
      return runRevert(state, parsed);
    case "reset":
      return runReset(state, parsed);
    case "rebase":
      return runRebase(state, parsed);
    case "reflog":
      return runReflog(state, parsed);
    case "bisect":
      return runBisect(state, parsed);
    case "worktree":
      return runWorktree(state, parsed);
    case "rerere":
      return runRerere(state, parsed);
    case "filter-repo":
      return runFilterRepo(state, parsed);
    case "remote":
      return runRemote(state, parsed);
    case "fetch":
      return runFetch(state, parsed);
    case "pull":
      return runPull(state, parsed);
    case "push":
      return runPush(state, parsed);
    case "config":
      return runConfig(state, parsed);
    default: {
      const advanced = advancedHandlers.get(parsed.subcommand);
      if (advanced) {
        return advanced(state, parsed);
      }
      const suggestion = findClosestCommand(parsed.subcommand);
      return {
        nextState: state,
        lines: [
          line(`git: '${parsed.subcommand}' is not a git command. See 'git --help'.`, "error"),
          ...(suggestion ? [line(`The most similar command is:\n\t${suggestion}`, "muted")] : []),
        ],
        exitCode: 1,
        events: [],
        ...(suggestion ? { coachTip: `Typo spotted - try 'git ${suggestion}'.` } : {}),
      };
    }
  }
}

function findClosestCommand(input: string): string | null {
  let best: { name: string; score: number } | null = null;
  for (const spec of GIT_COMMAND_CATALOG) {
    const dist = levenshtein(input, spec.name);
    if (dist <= 2 && (!best || dist < best.score)) {
      best = { name: spec.name, score: dist };
    }
  }
  return best?.name ?? null;
}

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    const row = dp[i];
    const prev = dp[i - 1];
    if (!row || !prev) continue;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
  }
  return dp[a.length]?.[b.length] ?? 99;
}

export interface AutocompleteSuggestion {
  value: string;
  description: string;
  kind: "command" | "flag" | "branch" | "tag" | "file" | "commit";
}

export function getAutocompleteSuggestions(
  state: RepoState,
  rawInput: string,
): AutocompleteSuggestion[] {
  const endsWithSpace = /\s$/.test(rawInput);
  const tokens = tokenizeShellInput(rawInput.trim());
  if (tokens.length === 0) {
    return [
      { value: "git", description: "Git CLI", kind: "command" },
      { value: "help", description: "List commands", kind: "command" },
      { value: "ls", description: "List workspace files", kind: "command" },
    ];
  }

  const currentToken = endsWithSpace ? "" : (tokens[tokens.length - 1] ?? "");

  if (tokens[0] === "git") {
    if (tokens.length === 1 && !endsWithSpace) {
      return [{ value: "git", description: "Git CLI", kind: "command" }];
    }
    if ((tokens.length === 1 && endsWithSpace) || (tokens.length === 2 && !endsWithSpace)) {
      return GIT_COMMAND_CATALOG.filter((c) => c.name.startsWith(currentToken)).map((c) => ({
        value: c.name,
        description: c.summary,
        kind: "command",
      }));
    }

    const sub = tokens[1] ?? "";
    const spec = getCommandSpec(sub);
    const suggestions: AutocompleteSuggestion[] = [];

    if (spec && (currentToken.startsWith("-") || currentToken === "")) {
      for (const flag of spec.flags) {
        const primary = flag.aliases[flag.aliases.length - 1] ?? `--${flag.canonical}`;
        const matchingAlias = flag.aliases.find((a) => a.startsWith(currentToken));
        if (currentToken.startsWith("-") && matchingAlias) {
          suggestions.push({ value: matchingAlias, description: flag.description, kind: "flag" });
        } else if (currentToken === "") {
          suggestions.push({ value: primary, description: flag.description, kind: "flag" });
        }
      }
    }

    if (!currentToken.startsWith("-")) {
      for (const branch of Object.keys(state.branches).sort()) {
        if (branch.startsWith(currentToken)) {
          suggestions.push({ value: branch, description: "Local branch", kind: "branch" });
        }
      }
      for (const remoteName of Object.keys(state.remotes).sort()) {
        const remote = state.remotes[remoteName];
        if (!remote) continue;
        for (const b of Object.keys(remote.tracking).sort()) {
          const full = `${remoteName}/${b}`;
          if (full.startsWith(currentToken)) {
            suggestions.push({
              value: full,
              description: "Remote tracking branch",
              kind: "branch",
            });
          }
        }
      }
      for (const tag of Object.keys(state.tags).sort()) {
        if (tag.startsWith(currentToken)) {
          suggestions.push({ value: tag, description: "Tag", kind: "tag" });
        }
      }
      const wt = getActiveWorktree(state);
      for (const file of Object.keys(wt.workingTree).sort()) {
        if (file.startsWith(currentToken)) {
          suggestions.push({ value: file, description: "Workspace file", kind: "file" });
        }
      }
    }

    return suggestions.slice(0, 12);
  }

  const wt = getActiveWorktree(state);
  return Object.keys(wt.workingTree)
    .filter((f) => f.startsWith(currentToken))
    .slice(0, 10)
    .map((f) => ({ value: f, description: "Workspace file", kind: "file" }));
}

export { applyConflictResolution, applyInteractiveRebasePlan, applyPatchHunkSelection };
