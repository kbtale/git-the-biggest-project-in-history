import { findFlagSpec, getCommandSpec } from "./flag-catalog";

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

export function tokenizeShellInput(raw: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let escaping = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i] ?? "";
    if (escaping) {
      current += ch;
      escaping = false;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      escaping = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
      continue;
    }
    current += ch;
  }

  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

function recordFlag(
  flags: Record<string, string | boolean | string[]>,
  key: string,
  value: string | boolean,
): void {
  const existing = flags[key];
  if (existing === undefined) {
    flags[key] = value;
    return;
  }
  if (Array.isArray(existing)) {
    existing.push(String(value));
    return;
  }
  if (typeof value === "string") {
    flags[key] = [String(existing), value];
    return;
  }
  flags[key] = value;
}

export function parseCommandLine(raw: string): ParsedCommand | null {
  const tokens = tokenizeShellInput(raw.trim());
  if (tokens.length === 0) {
    return null;
  }
  const program = tokens[0] ?? "";
  const flags: Record<string, string | boolean | string[]> = Object.create(null);
  const args: string[] = [];
  const pathspecs: string[] = [];

  if (program !== "git") {
    let afterSeparator = false;
    for (let i = 1; i < tokens.length; i++) {
      const token = tokens[i] ?? "";
      if (token === "--" && !afterSeparator) {
        afterSeparator = true;
        continue;
      }
      if (!afterSeparator && token.startsWith("--")) {
        const eqIdx = token.indexOf("=");
        if (eqIdx > 2) {
          recordFlag(flags, token.slice(2, eqIdx), token.slice(eqIdx + 1));
        } else {
          recordFlag(flags, token.slice(2), true);
        }
      } else if (!afterSeparator && token.startsWith("-") && token.length > 1) {
        for (const ch of token.slice(1)) {
          recordFlag(flags, ch, true);
        }
      } else if (afterSeparator) {
        pathspecs.push(token);
      } else {
        args.push(token);
      }
    }
    return { raw, program, subcommand: null, flags, args, pathspecs, tokens };
  }

  let idx = 1;
  while (idx < tokens.length && (tokens[idx] ?? "").startsWith("-")) {
    const token = tokens[idx] ?? "";
    if (token === "-C" || token === "-c") {
      const val = tokens[idx + 1] ?? "";
      recordFlag(flags, token.slice(1), val);
      idx += 2;
      continue;
    }
    if (token === "--version" || token === "-v" || token === "--help" || token === "-h") {
      recordFlag(flags, token.replace(/^-+/, ""), true);
      idx++;
      continue;
    }
    break;
  }

  const subcommand = tokens[idx] ?? null;
  const cmdSpec = subcommand ? getCommandSpec(subcommand) : undefined;
  idx++;

  let afterSeparator = false;
  while (idx < tokens.length) {
    const token = tokens[idx] ?? "";
    if (token === "--" && !afterSeparator) {
      afterSeparator = true;
      idx++;
      continue;
    }
    if (afterSeparator) {
      pathspecs.push(token);
      idx++;
      continue;
    }
    if (token === "-") {
      args.push(token);
      idx++;
      continue;
    }
    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      if (eqIdx > 2) {
        const rawName = token.slice(2, eqIdx);
        const value = token.slice(eqIdx + 1);
        const spec = cmdSpec ? findFlagSpec(cmdSpec, `--${rawName}`) : undefined;
        recordFlag(flags, spec?.canonical ?? rawName, value);
        idx++;
        continue;
      }
      const rawName = token.slice(2);
      const spec = cmdSpec ? findFlagSpec(cmdSpec, `--${rawName}`) : undefined;
      const canonical = spec?.canonical ?? rawName;
      if (spec?.takesValue) {
        const nextVal = tokens[idx + 1];
        if (nextVal !== undefined && (!nextVal.startsWith("-") || spec.optionalValue !== true)) {
          recordFlag(flags, canonical, nextVal);
          idx += 2;
          continue;
        }
      }
      recordFlag(flags, canonical, true);
      idx++;
      continue;
    }
    if (token.startsWith("-") && token.length > 1) {
      if (token.length === 2) {
        const shortName = token.slice(1);
        const spec = cmdSpec ? findFlagSpec(cmdSpec, token) : undefined;
        const canonical = spec?.canonical ?? shortName;
        if (spec?.takesValue) {
          const nextVal = tokens[idx + 1];
          if (nextVal !== undefined) {
            recordFlag(flags, canonical, nextVal);
            idx += 2;
            continue;
          }
        }
        recordFlag(flags, canonical, true);
        idx++;
        continue;
      }
      const firstChar = token.slice(0, 2);
      const firstSpec = cmdSpec ? findFlagSpec(cmdSpec, firstChar) : undefined;
      if (firstSpec?.takesValue && !firstSpec.optionalValue) {
        recordFlag(flags, firstSpec.canonical, token.slice(2));
        idx++;
        continue;
      }
      const chars = token.slice(1).split("");
      for (let c = 0; c < chars.length; c++) {
        const ch = chars[c] ?? "";
        const charSpec = cmdSpec ? findFlagSpec(cmdSpec, `-${ch}`) : undefined;
        const canonical = charSpec?.canonical ?? ch;
        if (charSpec?.takesValue && c === chars.length - 1) {
          const nextVal = tokens[idx + 1];
          if (nextVal !== undefined) {
            recordFlag(flags, canonical, nextVal);
            idx++;
            continue;
          }
        }
        recordFlag(flags, canonical, true);
      }
      idx++;
      continue;
    }
    args.push(token);
    idx++;
  }

  return { raw, program, subcommand, flags, args, pathspecs, tokens };
}

export function getFlagBool(parsed: ParsedCommand, name: string): boolean {
  const val = parsed.flags[name];
  return val === true || typeof val === "string" || Array.isArray(val);
}

export function getFlagString(parsed: ParsedCommand, name: string): string | undefined {
  const val = parsed.flags[name];
  if (typeof val === "string") {
    return val;
  }
  if (Array.isArray(val)) {
    return val[val.length - 1];
  }
  return undefined;
}

export function getFlagStringList(parsed: ParsedCommand, name: string): string[] {
  const val = parsed.flags[name];
  if (typeof val === "string") {
    return [val];
  }
  if (Array.isArray(val)) {
    return val;
  }
  return [];
}

export function dissectCommand(raw: string): DissectedToken[] {
  const tokens = tokenizeShellInput(raw.trim());
  if (tokens.length === 0) {
    return [];
  }
  const result: DissectedToken[] = [];
  const program = tokens[0] ?? "";

  if (program !== "git") {
    result.push({ raw: program, kind: "program", summary: "Workspace shell utility" });
    for (let i = 1; i < tokens.length; i++) {
      const tok = tokens[i] ?? "";
      result.push({
        raw: tok,
        kind: tok.startsWith("-") ? "flag" : "pathspec",
        summary: tok.startsWith("-") ? "Command option" : "Target argument",
      });
    }
    return result;
  }

  result.push({ raw: "git", kind: "program", summary: "Distributed version control CLI" });
  const subcommand = tokens[1];
  if (!subcommand) {
    return result;
  }
  const cmdSpec = getCommandSpec(subcommand);
  result.push({
    raw: subcommand,
    kind: cmdSpec ? "subcommand" : "unknown",
    summary: cmdSpec ? cmdSpec.summary : `Unknown git subcommand '${subcommand}'`,
  });

  let afterSeparator = false;
  let expectingValueFor: string | null = null;

  for (let i = 2; i < tokens.length; i++) {
    const tok = tokens[i] ?? "";
    if (expectingValueFor) {
      result.push({ raw: tok, kind: "value", summary: `Parameter for ${expectingValueFor}` });
      expectingValueFor = null;
      continue;
    }
    if (tok === "--" && !afterSeparator) {
      afterSeparator = true;
      result.push({
        raw: "--",
        kind: "separator",
        summary: "Disambiguates refs from file pathspecs",
      });
      continue;
    }
    if (afterSeparator) {
      result.push({ raw: tok, kind: "pathspec", summary: "File or pathspec filter" });
      continue;
    }
    if (tok.startsWith("-") && tok !== "-") {
      const flagKey = tok.includes("=") ? (tok.split("=")[0] ?? tok) : tok;
      const spec = cmdSpec ? findFlagSpec(cmdSpec, flagKey) : undefined;
      if (spec) {
        result.push({ raw: tok, kind: "flag", summary: spec.description });
        if (spec.takesValue && !tok.includes("=") && !spec.optionalValue) {
          expectingValueFor = flagKey;
        }
        continue;
      }
      if (!tok.startsWith("--") && tok.length > 2 && cmdSpec) {
        const summaries = tok
          .slice(1)
          .split("")
          .map((ch) => findFlagSpec(cmdSpec, `-${ch}`)?.description ?? `-${ch}`)
          .join(" + ");
        result.push({ raw: tok, kind: "flag", summary: summaries });
        continue;
      }
      result.push({ raw: tok, kind: "flag", summary: "Command flag" });
      continue;
    }
    if (
      tok.includes("..") ||
      tok.includes("~") ||
      tok.includes("^") ||
      tok.includes("@{") ||
      tok === "HEAD" ||
      tok === "-"
    ) {
      result.push({ raw: tok, kind: "ref", summary: describeRevisionToken(tok) });
      continue;
    }
    result.push({ raw: tok, kind: "ref", summary: "Branch, commit, tag, or path argument" });
  }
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
