import { getCommandSpec } from "./flag-catalog";
import { getActiveWorktree } from "./repo-helpers";
import type { RepoState } from "./types";

export type CommandTileKind = "guided" | "command" | "flag" | "arg";

export interface CommandTile {
  id: string;
  label: string;
  insert: string;
  kind: CommandTileKind;
}

const MAX_TILES = 8;
const TOKEN_MATCH_RE = /"[^"]*"|'[^']*'|\S+/g;
const STARTER_COMMANDS = [
  "git status",
  "git add",
  "git commit",
  "git switch",
  "git branch",
  "git merge",
  "git log",
  "git reflog",
  "git stash",
];

function classifyToken(token: string, idx: number): CommandTileKind {
  if (idx === 0 || (idx === 1 && !token.startsWith("-"))) return "command";
  if (token.startsWith("-")) return "flag";
  return "arg";
}

export function splitShellTokensPreservingQuotes(input: string): string[] {
  return input.match(TOKEN_MATCH_RE) ?? [];
}

function appendUnique(out: CommandTile[], seen: Set<string>, tile: CommandTile): void {
  if (out.length >= MAX_TILES || seen.has(tile.insert)) return;
  seen.add(tile.insert);
  out.push(tile);
}

function pushContextArgs(repo: RepoState, out: CommandTile[], seen: Set<string>): void {
  for (const branch of Object.keys(repo.branches).sort().slice(0, 3)) {
    appendUnique(out, seen, { id: `br-${branch}`, label: branch, insert: branch, kind: "arg" });
  }
  const wt = getActiveWorktree(repo);
  for (const path of Object.keys(wt.workingTree).sort().slice(0, 3)) {
    appendUnique(out, seen, { id: `file-${path}`, label: path, insert: path, kind: "arg" });
  }
}

function buildGuidedTiles(
  repo: RepoState,
  currentTokens: readonly string[],
  guidedCommand: string,
): CommandTile[] {
  const guidedTokens = splitShellTokensPreservingQuotes(guidedCommand);
  let matched = 0;
  while (matched < currentTokens.length && matched < guidedTokens.length) {
    if (currentTokens[matched] !== guidedTokens[matched]) break;
    matched += 1;
  }

  const out: CommandTile[] = [];
  const seen = new Set<string>();
  for (let i = matched; i < guidedTokens.length; i += 1) {
    const tok = guidedTokens[i] ?? "";
    const kind: CommandTileKind = i === matched ? "guided" : classifyToken(tok, i);
    appendUnique(out, seen, { id: `g-${i}-${tok}`, label: tok, insert: tok, kind });
  }
  pushContextArgs(repo, out, seen);
  return out;
}

function buildUnguidedTiles(repo: RepoState, currentTokens: readonly string[]): CommandTile[] {
  const out: CommandTile[] = [];
  const seen = new Set<string>();

  if (currentTokens.length === 0 || (currentTokens.length === 1 && currentTokens[0] === "git")) {
    for (const starter of STARTER_COMMANDS) {
      const insert = currentTokens[0] === "git" ? starter.slice(4) : starter;
      appendUnique(out, seen, {
        id: `cmd-${starter}`,
        label: insert,
        insert,
        kind: "command",
      });
    }
    return out;
  }

  const subcommand = currentTokens[0] === "git" ? (currentTokens[1] ?? "") : "";
  const spec = subcommand ? getCommandSpec(subcommand) : undefined;
  if (spec) {
    for (const flag of spec.flags.slice(0, 4)) {
      appendUnique(out, seen, {
        id: `fl-${flag.canonical}`,
        label: flag.canonical,
        insert: flag.canonical,
        kind: "flag",
      });
    }
  }
  pushContextArgs(repo, out, seen);
  return out;
}

export function buildCommandTiles(
  repo: RepoState,
  currentInput: string,
  guidedCommand?: string,
): CommandTile[] {
  const currentTokens = splitShellTokensPreservingQuotes(currentInput.trim());
  if (guidedCommand && guidedCommand.trim().length > 0) {
    return buildGuidedTiles(repo, currentTokens, guidedCommand);
  }
  return buildUnguidedTiles(repo, currentTokens);
}

export function appendTileToInput(currentInput: string, insert: string): string {
  const trimmed = currentInput.trim();
  return trimmed.length === 0 ? insert : `${trimmed} ${insert}`;
}

export function popLastTokenFromInput(currentInput: string): string {
  const tokens = splitShellTokensPreservingQuotes(currentInput.trim());
  if (tokens.length <= 1) return "";
  return tokens.slice(0, -1).join(" ");
}
