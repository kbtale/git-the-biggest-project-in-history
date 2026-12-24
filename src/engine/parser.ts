import { type CommandSpec, findFlagSpec, getCommandSpec } from "./flag-catalog";

export interface ParsedCommand {
  raw: string;
  program: string;
  subcommand: string | null;
  flags: Record<string, string | boolean | string[]>;
  args: string[];
  pathspecs: string[];
  tokens: string[];
}

export interface DissectedToken {
  raw: string;
  kind: "program" | "subcommand" | "flag" | "value" | "ref" | "pathspec" | "separator" | "unknown";
  summary: string;
}

type FlagMap = Record<string, string | boolean | string[]>;

interface TokenState {
  tokens: string[];
  current: string;
  quote: "'" | '"' | null;
  escaping: boolean;
}

const WHITESPACE_RE = /\s/;
const LEADING_DASH_RE = /^-+/;

function stepTokenizer(st: TokenState, ch: string): void {
  if (st.escaping) {
    st.current += ch;
    st.escaping = false;
    return;
  }
  if (ch === "\\" && st.quote !== "'") {
    st.escaping = true;
    return;
  }
  if (st.quote) {
    if (ch === st.quote) st.quote = null;
    else st.current += ch;
    return;
  }
  if (ch === "'" || ch === '"') {
    st.quote = ch;
    return;
  }
  if (WHITESPACE_RE.test(ch)) {
    if (st.current.length > 0) {
      st.tokens.push(st.current);
      st.current = "";
    }
    return;
  }
  st.current += ch;
}

export function tokenizeShellInput(raw: string): string[] {
  const st: TokenState = { tokens: [], current: "", quote: null, escaping: false };
  for (const ch of raw) stepTokenizer(st, ch);
  if (st.current.length > 0) st.tokens.push(st.current);
  return st.tokens;
}

function recordFlag(flags: FlagMap, key: string, value: string | boolean): void {
  const existing = flags[key];
  if (existing === undefined) {
    flags[key] = value;
  } else if (Array.isArray(existing)) {
    existing.push(String(value));
  } else if (typeof value === "string") {
    flags[key] = [String(existing), value];
  } else {
    flags[key] = value;
  }
}

function recordNonGitFlag(flags: FlagMap, token: string): void {
  if (token.startsWith("--")) {
    const eq = token.indexOf("=");
    if (eq > 2) recordFlag(flags, token.slice(2, eq), token.slice(eq + 1));
    else recordFlag(flags, token.slice(2), true);
    return;
  }
  for (const ch of token.slice(1)) recordFlag(flags, ch, true);
}

function parseNonGitCommand(raw: string, tokens: string[]): ParsedCommand {
  const flags: FlagMap = Object.create(null);
  const args: string[] = [];
  const pathspecs: string[] = [];
  let afterSep = false;

  for (const token of tokens.slice(1)) {
    if (token === "--" && !afterSep) afterSep = true;
    else if (afterSep) pathspecs.push(token);
    else if (token.startsWith("-") && token.length > 1) recordNonGitFlag(flags, token);
    else args.push(token);
  }
  return { raw, program: tokens[0] ?? "", subcommand: null, flags, args, pathspecs, tokens };
}

function parseGitGlobalFlags(tokens: string[], flags: FlagMap): number {
  let idx = 1;
  while (idx < tokens.length && (tokens[idx] ?? "").startsWith("-")) {
    const token = tokens[idx] ?? "";
    if (token === "-C" || token === "-c") {
      recordFlag(flags, token.slice(1), tokens[idx + 1] ?? "");
      idx += 2;
    } else if (token === "--version" || token === "-v" || token === "--help" || token === "-h") {
      recordFlag(flags, token.replace(LEADING_DASH_RE, ""), true);
      idx++;
    } else {
      break;
    }
  }
  return idx;
}

function parseLongFlag(
  token: string,
  nextVal: string | undefined,
  cmdSpec: CommandSpec | undefined,
  flags: FlagMap,
): number {
  const eq = token.indexOf("=");
  if (eq > 2) {
    const rawName = token.slice(2, eq);
    const spec = cmdSpec ? findFlagSpec(cmdSpec, `--${rawName}`) : undefined;
    recordFlag(flags, spec?.canonical ?? rawName, token.slice(eq + 1));
    return 1;
  }
  const rawName = token.slice(2);
  const spec = cmdSpec ? findFlagSpec(cmdSpec, `--${rawName}`) : undefined;
  const canonical = spec?.canonical ?? rawName;
  if (spec?.takesValue && !spec.optionalValue && nextVal !== undefined) {
    recordFlag(flags, canonical, nextVal);
    return 2;
  }
  recordFlag(flags, canonical, true);
  return 1;
}

function parseClusteredShorts(
  chars: string,
  nextVal: string | undefined,
  cmdSpec: CommandSpec | undefined,
  flags: FlagMap,
): number {
  let advance = 1;
  for (let c = 0; c < chars.length; c++) {
    const ch = chars[c] ?? "";
    const spec = cmdSpec ? findFlagSpec(cmdSpec, `-${ch}`) : undefined;
    const canonical = spec?.canonical ?? ch;
    if (spec?.takesValue && c === chars.length - 1 && nextVal !== undefined) {
      recordFlag(flags, canonical, nextVal);
      advance = 2;
    } else {
      recordFlag(flags, canonical, true);
    }
  }
  return advance;
}

function parseShortFlags(
  token: string,
  nextVal: string | undefined,
  cmdSpec: CommandSpec | undefined,
  flags: FlagMap,
): number {
  const firstSpec = cmdSpec ? findFlagSpec(cmdSpec, token.slice(0, 2)) : undefined;
  if (token.length === 2) {
    const canonical = firstSpec?.canonical ?? token.slice(1);
    if (firstSpec?.takesValue && nextVal !== undefined) {
      recordFlag(flags, canonical, nextVal);
      return 2;
    }
    recordFlag(flags, canonical, true);
    return 1;
  }
  if (firstSpec?.takesValue && !firstSpec.optionalValue) {
    recordFlag(flags, firstSpec.canonical, token.slice(2));
    return 1;
  }
  return parseClusteredShorts(token.slice(1), nextVal, cmdSpec, flags);
}

function parseGitArgs(
  tokens: string[],
  startIdx: number,
  cmdSpec: CommandSpec | undefined,
  flags: FlagMap,
): { args: string[]; pathspecs: string[] } {
  const args: string[] = [];
  const pathspecs: string[] = [];
  let afterSep = false;
  let idx = startIdx;
  while (idx < tokens.length) {
    const token = tokens[idx] ?? "";
    if (token === "--" && !afterSep) {
      afterSep = true;
      idx++;
    } else if (afterSep) {
      pathspecs.push(token);
      idx++;
    } else if (token.startsWith("--")) {
      idx += parseLongFlag(token, tokens[idx + 1], cmdSpec, flags);
    } else if (token.startsWith("-") && token.length > 1) {
      idx += parseShortFlags(token, tokens[idx + 1], cmdSpec, flags);
    } else {
      args.push(token);
      idx++;
    }
  }
  return { args, pathspecs };
}

export function parseCommandLine(raw: string): ParsedCommand | null {
  const tokens = tokenizeShellInput(raw.trim());
  if (tokens.length === 0) return null;
  if (tokens[0] !== "git") return parseNonGitCommand(raw, tokens);

  const flags: FlagMap = Object.create(null);
  const idx = parseGitGlobalFlags(tokens, flags);
  const subcommand = tokens[idx] ?? null;
  const cmdSpec = subcommand ? getCommandSpec(subcommand) : undefined;
  const { args, pathspecs } = parseGitArgs(tokens, idx + 1, cmdSpec, flags);
  return { raw, program: "git", subcommand, flags, args, pathspecs, tokens };
}

export function getFlagBool(parsed: ParsedCommand, name: string): boolean {
  const val = parsed.flags[name];
  return val === true || typeof val === "string" || Array.isArray(val);
}

export function getFlagString(parsed: ParsedCommand, name: string): string | undefined {
  const val = parsed.flags[name];
  if (typeof val === "string") return val;
  if (Array.isArray(val)) return val[val.length - 1];
  return undefined;
}

export function getFlagStringList(parsed: ParsedCommand, name: string): string[] {
  const val = parsed.flags[name];
  if (typeof val === "string") return [val];
  if (Array.isArray(val)) return val;
  return [];
}

function dissectFlagToken(
  tok: string,
  cmdSpec: CommandSpec | undefined,
): { token: DissectedToken; nextValueFor: string | null } {
  const flagKey = tok.includes("=") ? (tok.split("=")[0] ?? tok) : tok;
  const spec = cmdSpec ? findFlagSpec(cmdSpec, flagKey) : undefined;
  if (spec) {
    const nextValueFor =
      spec.takesValue && !tok.includes("=") && !spec.optionalValue ? flagKey : null;
    return { token: { raw: tok, kind: "flag", summary: spec.description }, nextValueFor };
  }
  if (!tok.startsWith("--") && tok.length > 2 && cmdSpec) {
    const summary = tok
      .slice(1)
      .split("")
      .map((ch) => findFlagSpec(cmdSpec, `-${ch}`)?.description ?? `-${ch}`)
      .join(" + ");
    return { token: { raw: tok, kind: "flag", summary }, nextValueFor: null };
  }
  return { token: { raw: tok, kind: "flag", summary: "Command flag" }, nextValueFor: null };
}

function isRevisionToken(tok: string): boolean {
  return (
    tok === "HEAD" ||
    tok === "-" ||
    tok.includes("..") ||
    tok.includes("~") ||
    tok.includes("^") ||
    tok.includes("@{")
  );
}

function dissectGitTail(tail: string[], cmdSpec: CommandSpec | undefined): DissectedToken[] {
  const out: DissectedToken[] = [];
  let afterSep = false;
  let expectingValueFor: string | null = null;
  for (const tok of tail) {
    if (expectingValueFor) {
      out.push({ raw: tok, kind: "value", summary: `Parameter for ${expectingValueFor}` });
      expectingValueFor = null;
    } else if (tok === "--" && !afterSep) {
      afterSep = true;
      out.push({
        raw: "--",
        kind: "separator",
        summary: "Disambiguates refs from file pathspecs",
      });
    } else if (afterSep) {
      out.push({ raw: tok, kind: "pathspec", summary: "File or pathspec filter" });
    } else if (tok.startsWith("-") && tok !== "-") {
      const { token, nextValueFor } = dissectFlagToken(tok, cmdSpec);
      out.push(token);
      expectingValueFor = nextValueFor;
    } else {
      const summary = isRevisionToken(tok)
        ? describeRevisionToken(tok)
        : "Branch, commit, tag, or path argument";
      out.push({ raw: tok, kind: "ref", summary });
    }
  }
  return out;
}

export function dissectCommand(raw: string): DissectedToken[] {
  const tokens = tokenizeShellInput(raw.trim());
  if (tokens.length === 0) return [];
  const program = tokens[0] ?? "";
  if (program !== "git") {
    return [
      { raw: program, kind: "program", summary: "Workspace shell utility" },
      ...tokens.slice(1).map(
        (tok): DissectedToken => ({
          raw: tok,
          kind: tok.startsWith("-") ? "flag" : "pathspec",
          summary: tok.startsWith("-") ? "Command option" : "Target argument",
        }),
      ),
    ];
  }

  const result: DissectedToken[] = [
    { raw: "git", kind: "program", summary: "Distributed version control CLI" },
  ];
  const subcommand = tokens[1];
  if (!subcommand) return result;
  const cmdSpec = getCommandSpec(subcommand);
  result.push({
    raw: subcommand,
    kind: cmdSpec ? "subcommand" : "unknown",
    summary: cmdSpec ? cmdSpec.summary : `Unknown git subcommand '${subcommand}'`,
  });
  result.push(...dissectGitTail(tokens.slice(2), cmdSpec));
  return result;
}

function describeRevisionToken(token: string): string {
  if (token === "-") return "Previous checked-out branch";
  if (token === "HEAD") return "Currently checked-out commit or branch";
  if (token.includes("...")) return "Symmetric difference range between two refs";
  if (token.includes("..")) return "Commit range reachable from right, excluding left";
  if (token.includes("@{u}") || token.includes("@{upstream}"))
    return "Configured upstream tracking branch";
  if (token.includes("@{")) return "Reflog entry selector by historical step";
  if (token.includes("^2")) return "Second parent of a merge commit";
  if (token.includes("^")) return "Parent commit selector";
  if (token.includes("~")) return "First-parent ancestor N generations back";
  return "Revision expression";
}
