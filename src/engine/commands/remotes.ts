import { assertSafeKey, createSafeRecord, isForbiddenKey } from "../../security/safe-keys";
import { getFlagBool, getFlagString, type ParsedCommand } from "../parser";
import { cloneRepoState, getHeadBranchName, isAncestor, resolveRevision } from "../repo-helpers";
import type { ExecutionResult, GraphAnimationEvent, RepoState, TerminalLine } from "../types";
import { runMerge } from "./branching";
import { runRebase } from "./history";

function line(text: string, tone: TerminalLine["tone"] = "default"): TerminalLine {
  return { text, tone };
}

function err(state: RepoState, message: string, coachTip?: string): ExecutionResult {
  return {
    nextState: state,
    lines: [line(message, "error")],
    exitCode: 1,
    events: [],
    ...(coachTip ? { coachTip } : {}),
  };
}

export function runRemote(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const verbose = getFlagBool(parsed, "verbose");
  const sub = parsed.args[0];

  if (!sub) {
    const out: TerminalLine[] = [];
    for (const name of Object.keys(state.remotes).sort()) {
      const remote = state.remotes[name];
      if (!remote) continue;
      if (verbose) {
        out.push(line(`${name}\t${remote.url} (fetch)`, "default"));
        out.push(line(`${name}\t${remote.url} (push)`, "default"));
      } else {
        out.push(line(name, "default"));
      }
    }
    return { nextState: state, lines: out, exitCode: 0, events: [] };
  }

  if (sub === "add") {
    const name = parsed.args[1] ?? "";
    const url = parsed.args[2] ?? "";
    if (!name || !url || isForbiddenKey(name)) {
      return err(state, "usage: git remote add <name> <url>");
    }
    if (state.remotes[name]) return err(state, `error: remote ${name} already exists.`);
    const next = cloneRepoState(state);
    next.remotes[name] = {
      name,
      url,
      branches: createSafeRecord<string>(),
      tags: createSafeRecord<string>(),
      tracking: createSafeRecord<string>(),
    };
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  if (sub === "remove" || sub === "rm") {
    const name = parsed.args[1] ?? "";
    if (!state.remotes[name]) return err(state, `error: No such remote: '${name}'`);
    const next = cloneRepoState(state);
    delete next.remotes[name];
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  if (sub === "rename") {
    const oldName = parsed.args[1] ?? "";
    const newName = parsed.args[2] ?? "";
    if (!state.remotes[oldName] || !newName || isForbiddenKey(newName)) {
      return err(state, `error: Could not rename remote '${oldName}'`);
    }
    const next = cloneRepoState(state);
    const remote = next.remotes[oldName];
    if (remote) {
      delete next.remotes[oldName];
      next.remotes[newName] = { ...remote, name: newName };
    }
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  if (sub === "set-url") {
    const name = parsed.args[1] ?? "";
    const url = parsed.args[2] ?? "";
    if (!state.remotes[name] || !url) return err(state, "usage: git remote set-url <name> <url>");
    const next = cloneRepoState(state);
    const remote = next.remotes[name];
    if (remote) remote.url = url;
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  if (sub === "show") {
    const name = parsed.args[1] ?? "origin";
    const remote = state.remotes[name];
    if (!remote) return err(state, `fatal: '${name}' does not appear to be a git repository`);
    const out: TerminalLine[] = [
      line(`* remote ${name}`, "accent"),
      line(`  Fetch URL: ${remote.url}`, "muted"),
      line(`  Push  URL: ${remote.url}`, "muted"),
      line("  Remote branches:", "default"),
      ...Object.keys(remote.branches)
        .sort()
        .map((b) => line(`    ${b} tracked (${remote.branches[b]})`, "muted")),
    ];
    return { nextState: state, lines: out, exitCode: 0, events: [] };
  }

  if (sub === "prune") {
    const name = parsed.args[1] ?? "origin";
    const remote = state.remotes[name];
    if (!remote) return err(state, `fatal: '${name}' does not appear to be a git repository`);
    const next = cloneRepoState(state);
    const nextRemote = next.remotes[name];
    const out: TerminalLine[] = [];
    if (nextRemote) {
      for (const b of Object.keys(nextRemote.tracking)) {
        if (!nextRemote.branches[b]) {
          delete nextRemote.tracking[b];
          out.push(line(` * [pruned] ${name}/${b}`, "muted"));
        }
      }
    }
    return { nextState: next, lines: out, exitCode: 0, events: [] };
  }

  return err(state, `error: unknown remote subcommand '${sub}'`);
}

export function runFetch(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const all = getFlagBool(parsed, "all");
  const prune = getFlagBool(parsed, "prune");
  const tags = getFlagBool(parsed, "tags");
  const dryRun = getFlagBool(parsed, "dry-run");

  const remoteNames = all ? Object.keys(state.remotes).sort() : [parsed.args[0] ?? "origin"];

  const next = cloneRepoState(state);
  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];

  for (const name of remoteNames) {
    const remote = next.remotes[name];
    if (!remote) {
      return err(state, `fatal: '${name}' does not appear to be a git repository`);
    }
    for (const branch of Object.keys(remote.branches).sort()) {
      const remoteHash = remote.branches[branch] ?? "";
      const prevTracking = remote.tracking[branch];
      if (prevTracking !== remoteHash) {
        if (!dryRun) {
          remote.tracking[branch] = remoteHash;
          next.fetchHead = remoteHash;
        }
        out.push(
          line(
            `   ${prevTracking ?? "0000000"}..${remoteHash}  ${branch} -> ${name}/${branch}`,
            "accent",
          ),
        );
        events.push({ type: "remote-synced", remote: name, branch, hash: remoteHash });
      }
    }
    if (prune) {
      for (const tracked of Object.keys(remote.tracking).sort()) {
        if (!remote.branches[tracked]) {
          if (!dryRun) delete remote.tracking[tracked];
          out.push(line(` - [deleted]         (none) -> ${name}/${tracked}`, "warning"));
        }
      }
    }
    if (tags) {
      for (const tagName of Object.keys(remote.tags).sort()) {
        const target = remote.tags[tagName] ?? "";
        if (!next.tags[tagName]) {
          if (!dryRun) {
            next.tags[tagName] = { name: tagName, target, annotated: false };
          }
          out.push(line(` * [new tag]         ${tagName} -> ${tagName}`, "muted"));
        }
      }
    }
  }

  if (out.length === 0) {
    out.push(line("Already up to date with remote.", "muted"));
  }
  return {
    nextState: dryRun ? state : next,
    lines: out,
    exitCode: 0,
    events: dryRun ? [] : events,
  };
}

export function runPull(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const useRebase = getFlagBool(parsed, "rebase") || state.config["pull.rebase"] === "true";
  const ffOnly = getFlagBool(parsed, "ff-only");
  const noFf = getFlagBool(parsed, "no-ff");
  const autostash = getFlagBool(parsed, "autostash");
  const prune = getFlagBool(parsed, "prune");

  const branchName = getHeadBranchName(state);
  if (!branchName) {
    return err(
      state,
      "You are not currently on a branch. Please specify which branch you want to merge with.",
    );
  }

  const remoteName = parsed.args[0] ?? state.branchUpstreams[branchName]?.split("/")[0] ?? "origin";
  const remoteBranch =
    parsed.args[1] ??
    state.branchUpstreams[branchName]?.split("/").slice(1).join("/") ??
    branchName;

  const fetched = runFetch(state, {
    raw: `git fetch ${remoteName}`,
    program: "git",
    subcommand: "fetch",
    flags: prune ? { prune: true } : {},
    args: [remoteName],
    pathspecs: [],
    tokens: ["git", "fetch", remoteName],
  });
  if (fetched.exitCode !== 0) return fetched;

  const targetRef = `${remoteName}/${remoteBranch}`;
  if (useRebase) {
    const rebased = runRebase(fetched.nextState, {
      raw: `git rebase ${targetRef}`,
      program: "git",
      subcommand: "rebase",
      flags: autostash ? { autostash: true } : {},
      args: [targetRef],
      pathspecs: [],
      tokens: ["git", "rebase", targetRef],
    });
    return {
      ...rebased,
      lines: [...fetched.lines, ...rebased.lines],
      events: [...fetched.events, ...rebased.events],
    };
  }

  const mergeFlags: Record<string, string | boolean | string[]> = {};
  if (ffOnly) mergeFlags["ff-only"] = true;
  if (noFf) mergeFlags["no-ff"] = true;

  const merged = runMerge(fetched.nextState, {
    raw: `git merge ${targetRef}`,
    program: "git",
    subcommand: "merge",
    flags: mergeFlags,
    args: [targetRef],
    pathspecs: [],
    tokens: ["git", "merge", targetRef],
  });
  return {
    ...merged,
    lines: [...fetched.lines, ...merged.lines],
    events: [...fetched.events, ...merged.events],
  };
}

export function runPush(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const setUpstream = getFlagBool(parsed, "set-upstream");
  const rawForce = getFlagBool(parsed, "force");
  const forceWithLease = getFlagBool(parsed, "force-with-lease");
  const forceLeaseValue = getFlagString(parsed, "force-with-lease");
  const forceIfIncludes = getFlagBool(parsed, "force-if-includes");
  const del = getFlagBool(parsed, "delete");
  const pushTags = getFlagBool(parsed, "tags");
  const pushAll = getFlagBool(parsed, "all");
  const dryRun = getFlagBool(parsed, "dry-run");

  const branchName = getHeadBranchName(state);
  const remoteName = parsed.args[0] ?? "origin";
  const remote = state.remotes[remoteName];
  if (!remote) {
    return err(state, `fatal: '${remoteName}' does not appear to be a git repository`);
  }

  const next = cloneRepoState(state);
  const nextRemote = next.remotes[remoteName];
  if (!nextRemote) return err(state, `fatal: remote '${remoteName}' not found`);

  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];

  if (del) {
    const targetBranch = parsed.args[1];
    if (!targetBranch || !nextRemote.branches[targetBranch]) {
      return err(
        state,
        `error: unable to delete '${targetBranch ?? ""}': remote ref does not exist`,
      );
    }
    if (!dryRun) {
      delete nextRemote.branches[targetBranch];
      delete nextRemote.tracking[targetBranch];
    }
    out.push(line(` - [deleted]         ${targetBranch}`, "warning"));
    return { nextState: dryRun ? state : next, lines: out, exitCode: 0, events: [] };
  }

  const branchesToPush = pushAll
    ? Object.keys(next.branches).sort()
    : [parsed.args[1] ?? branchName ?? ""].filter(Boolean);

  if (branchesToPush.length === 0 && !pushTags) {
    return err(state, "fatal: You are not currently on a branch. Specify a branch to push.");
  }

  for (const b of branchesToPush) {
    const localHash = next.branches[b];
    if (!localHash) {
      return err(state, `error: src refspec ${b} does not match any`);
    }

    const remoteTip = nextRemote.branches[b];
    const trackingTip = nextRemote.tracking[b];

    if (remoteTip && remoteTip === localHash) {
      out.push(line(`Everything up-to-date (${remoteName}/${b})`, "muted"));
      if (setUpstream && !dryRun) {
        next.branchUpstreams[b] = `${remoteName}/${b}`;
      }
      continue;
    }

    const isFastForward = !remoteTip || isAncestor(next, remoteTip, localHash);

    if (!isFastForward) {
      if (!rawForce && !forceWithLease) {
        return err(
          state,
          `! [rejected]        ${b} -> ${b} (non-fast-forward)\nerror: failed to push some refs to '${nextRemote.url}'`,
          "History diverged from the remote. After intentional local history rewrites, use 'git push --force-with-lease' (never blind --force).",
        );
      }

      if (rawForce && !forceWithLease && next.forbidUnsafeForcePush) {
        return err(
          state,
          `PROVIDENCE-GATE: Raw --force push rejected by Heavig Security Policy. Use --force-with-lease to prevent overwriting unseen teammate commits.`,
          "Replace -f/--force with --force-with-lease (and optionally --force-if-includes).",
        );
      }

      if (forceWithLease) {
        const expectedTip = forceLeaseValue?.includes(":")
          ? resolveRevision(next, forceLeaseValue.split(":")[1] ?? "")
          : trackingTip;
        if (remoteTip && expectedTip !== remoteTip) {
          return err(
            state,
            `! [rejected]        ${b} -> ${b} (stale info)\nerror: failed to push some refs to '${nextRemote.url}'`,
            "Remote changed since your last fetch! Run 'git fetch' first to inspect remote commits before retrying --force-with-lease.",
          );
        }
        if (forceIfIncludes && remoteTip) {
          const seenInReflog =
            next.reflog.some((e) => e.hash === remoteTip) ||
            (next.branchReflogs[b]?.some((e) => e.hash === remoteTip) ?? false) ||
            trackingTip === remoteTip;
          if (!seenInReflog) {
            return err(
              state,
              `! [rejected]        ${b} -> ${b} (remote ref updated since checkout)`,
              "Fetch and integrate the remote tip into your local reflog before using --force-if-includes.",
            );
          }
        }
      }
    }

    if (!dryRun) {
      nextRemote.branches[b] = localHash;
      nextRemote.tracking[b] = localHash;
      if (setUpstream) {
        next.branchUpstreams[b] = `${remoteName}/${b}`;
      }
    }

    const marker = isFastForward ? "  " : "+ ";
    const suffix = isFastForward ? "" : " (forced update)";
    out.push(
      line(
        `${marker}${remoteTip ?? "0000000"}..${localHash}  ${b} -> ${b}${suffix}`,
        isFastForward ? "success" : "warning",
      ),
    );
    events.push({ type: "remote-synced", remote: remoteName, branch: b, hash: localHash });
  }

  if (pushTags) {
    for (const tagName of Object.keys(next.tags).sort()) {
      const target = next.tags[tagName]?.target ?? "";
      if (nextRemote.tags[tagName] !== target) {
        if (!dryRun) nextRemote.tags[tagName] = target;
        out.push(line(` * [new tag]         ${tagName} -> ${tagName}`, "accent"));
      }
    }
  }

  if (dryRun) {
    out.unshift(line(`To ${nextRemote.url} (dry-run)`, "muted"));
  }

  return {
    nextState: dryRun ? state : next,
    lines: out,
    exitCode: 0,
    events: dryRun ? [] : events,
  };
}

export function runConfig(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const listFlag = getFlagBool(parsed, "list");
  const getKey = getFlagString(parsed, "get");
  const unsetKey = getFlagString(parsed, "unset");

  if (listFlag) {
    const out = Object.keys(state.config)
      .sort()
      .map((k) => line(`${k}=${state.config[k] ?? ""}`, "default"));
    return { nextState: state, lines: out, exitCode: 0, events: [] };
  }

  if (getKey) {
    const key = getKey.toLowerCase();
    const val = state.config[key];
    if (val === undefined) return { nextState: state, lines: [], exitCode: 1, events: [] };
    return { nextState: state, lines: [line(val, "default")], exitCode: 0, events: [] };
  }

  if (unsetKey) {
    const key = unsetKey.toLowerCase();
    if (isForbiddenKey(key)) return err(state, `error: invalid config key '${key}'`);
    const next = cloneRepoState(state);
    delete next.config[key];
    return { nextState: next, lines: [], exitCode: 0, events: [] };
  }

  const keyRaw = parsed.args[0];
  if (!keyRaw)
    return err(state, "usage: git config [--list | --get <key> | --unset <key> | <key> <value>]");
  const key = keyRaw.toLowerCase();
  if (isForbiddenKey(key) || !/^[a-z0-9._-]+$/.test(key)) {
    return err(state, `error: invalid config key '${keyRaw}'`);
  }

  const value = parsed.args[1];
  if (value === undefined) {
    const existing = state.config[key];
    if (existing === undefined) return { nextState: state, lines: [], exitCode: 1, events: [] };
    return { nextState: state, lines: [line(existing, "default")], exitCode: 0, events: [] };
  }

  assertSafeKey(key);
  const next = cloneRepoState(state);
  next.config[key] = value;
  return {
    nextState: next,
    lines: [line(`Set ${key} = ${value}`, "success")],
    exitCode: 0,
    events: [],
  };
}
