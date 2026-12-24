import { assertSafeKey, createSafeRecord, isForbiddenKey } from "../../security/safe-keys";
import { getFlagBool, getFlagString, type ParsedCommand } from "../parser";
import { cloneRepoState, getHeadBranchName, isAncestor, resolveRevision } from "../repo-helpers";
import type {
  ExecutionResult,
  GraphAnimationEvent,
  RemoteState,
  RepoState,
  TerminalLine,
} from "../types";
import { runMerge } from "./branching";
import { runRebase } from "./history";
import { err, line, ok } from "./shared";

const CONFIG_KEY_RE = /^[a-z0-9._-]+$/;

function syntheticGit(
  subcommand: string,
  args: string[],
  flags: Record<string, string | boolean | string[]> = {},
): ParsedCommand {
  return {
    raw: `git ${subcommand} ${args.join(" ")}`,
    program: "git",
    subcommand,
    flags,
    args,
    pathspecs: [],
    tokens: ["git", subcommand, ...args],
  };
}

function listRemotes(state: RepoState, verbose: boolean): ExecutionResult {
  const out: TerminalLine[] = [];
  for (const name of Object.keys(state.remotes).sort()) {
    const r = state.remotes[name];
    if (!r) continue;
    if (verbose)
      out.push(
        line(`${name}\t${r.url} (fetch)`, "default"),
        line(`${name}\t${r.url} (push)`, "default"),
      );
    else out.push(line(name, "default"));
  }
  return ok(state, out);
}

const REMOTE_SUBS: Record<string, (state: RepoState, args: string[]) => ExecutionResult> = {
  add: (state, args) => {
    const [name = "", url = ""] = args;
    if (!name || !url || isForbiddenKey(name))
      return err(state, "usage: git remote add <name> <url>");
    if (state.remotes[name]) return err(state, `error: remote ${name} already exists.`);
    const next = cloneRepoState(state);
    next.remotes[name] = {
      name,
      url,
      branches: createSafeRecord(),
      tags: createSafeRecord(),
      tracking: createSafeRecord(),
    };
    return ok(next);
  },
  remove: (state, args) => {
    const name = args[0] ?? "";
    if (!state.remotes[name]) return err(state, `error: No such remote: '${name}'`);
    const next = cloneRepoState(state);
    delete next.remotes[name];
    return ok(next);
  },
  rename: (state, args) => {
    const [oldName = "", newName = ""] = args;
    if (!state.remotes[oldName] || !newName || isForbiddenKey(newName))
      return err(state, `error: Could not rename remote '${oldName}'`);
    const next = cloneRepoState(state);
    const r = next.remotes[oldName];
    if (r) {
      delete next.remotes[oldName];
      next.remotes[newName] = { ...r, name: newName };
    }
    return ok(next);
  },
  "set-url": (state, args) => {
    const [name = "", url = ""] = args;
    if (!state.remotes[name] || !url) return err(state, "usage: git remote set-url <name> <url>");
    const next = cloneRepoState(state);
    const r = next.remotes[name];
    if (r) r.url = url;
    return ok(next);
  },
  show: (state, args) => {
    const name = args[0] ?? "origin";
    const r = state.remotes[name];
    if (!r) return err(state, `fatal: '${name}' does not appear to be a git repository`);
    return ok(state, [
      line(`* remote ${name}`, "accent"),
      line(`  Fetch URL: ${r.url}`, "muted"),
      line(`  Push  URL: ${r.url}`, "muted"),
      line("  Remote branches:", "default"),
      ...Object.keys(r.branches)
        .sort()
        .map((b) => line(`    ${b} tracked (${r.branches[b]})`, "muted")),
    ]);
  },
  prune: (state, args) => {
    const name = args[0] ?? "origin";
    if (!state.remotes[name])
      return err(state, `fatal: '${name}' does not appear to be a git repository`);
    const next = cloneRepoState(state);
    const r = next.remotes[name];
    const out: TerminalLine[] = [];
    for (const b of Object.keys(r?.tracking ?? {})) {
      if (r && !r.branches[b]) {
        delete r.tracking[b];
        out.push(line(` * [pruned] ${name}/${b}`, "muted"));
      }
    }
    return ok(next, out);
  },
};

export function runRemote(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const sub = parsed.args[0];
  if (!sub) return listRemotes(state, getFlagBool(parsed, "verbose"));
  const key = sub === "rm" ? "remove" : sub;
  const handler = REMOTE_SUBS[key];
  return handler
    ? handler(state, parsed.args.slice(1))
    : err(state, `error: unknown remote subcommand '${sub}'`);
}

function pruneRemoteTracking(
  remote: RemoteState,
  name: string,
  dryRun: boolean,
  out: TerminalLine[],
): void {
  for (const tracked of Object.keys(remote.tracking).sort()) {
    if (remote.branches[tracked]) continue;
    if (!dryRun) delete remote.tracking[tracked];
    out.push(line(` - [deleted]         (none) -> ${name}/${tracked}`, "warning"));
  }
}

function fetchRemoteTags(
  next: RepoState,
  remote: RemoteState,
  dryRun: boolean,
  out: TerminalLine[],
): void {
  for (const tagName of Object.keys(remote.tags).sort()) {
    if (next.tags[tagName]) continue;
    const target = remote.tags[tagName] ?? "";
    if (!dryRun) next.tags[tagName] = { name: tagName, target, annotated: false };
    out.push(line(` * [new tag]         ${tagName} -> ${tagName}`, "muted"));
  }
}

function syncOneRemote(
  next: RepoState,
  name: string,
  remote: RemoteState,
  opts: { prune: boolean; tags: boolean; dryRun: boolean },
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): void {
  for (const branch of Object.keys(remote.branches).sort()) {
    const hash = remote.branches[branch] ?? "";
    const prev = remote.tracking[branch];
    if (prev === hash) continue;
    if (!opts.dryRun) {
      remote.tracking[branch] = hash;
      next.fetchHead = hash;
    }
    out.push(line(`   ${prev ?? "0000000"}..${hash}  ${branch} -> ${name}/${branch}`, "accent"));
    events.push({ type: "remote-synced", remote: name, branch, hash });
  }
  if (opts.prune) pruneRemoteTracking(remote, name, opts.dryRun, out);
  if (opts.tags) fetchRemoteTags(next, remote, opts.dryRun, out);
}

export function runFetch(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const names = getFlagBool(parsed, "all")
    ? Object.keys(state.remotes).sort()
    : [parsed.args[0] ?? "origin"];
  const dryRun = getFlagBool(parsed, "dry-run");
  const opts = { prune: getFlagBool(parsed, "prune"), tags: getFlagBool(parsed, "tags"), dryRun };
  const next = cloneRepoState(state);
  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];
  for (const name of names) {
    const remote = next.remotes[name];
    if (!remote) return err(state, `fatal: '${name}' does not appear to be a git repository`);
    syncOneRemote(next, name, remote, opts, out, events);
  }
  if (out.length === 0) out.push(line("Already up to date with remote.", "muted"));
  return ok(dryRun ? state : next, out, dryRun ? [] : events);
}

export function runPull(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const branch = getHeadBranchName(state);
  if (!branch)
    return err(
      state,
      "You are not currently on a branch. Please specify which branch you want to merge with.",
    );
  const remoteName = parsed.args[0] ?? state.branchUpstreams[branch]?.split("/")[0] ?? "origin";
  const remoteBranch =
    parsed.args[1] ?? state.branchUpstreams[branch]?.split("/").slice(1).join("/") ?? branch;
  const fetched = runFetch(
    state,
    syntheticGit("fetch", [remoteName], getFlagBool(parsed, "prune") ? { prune: true } : {}),
  );
  if (fetched.exitCode !== 0) return fetched;
  const targetRef = `${remoteName}/${remoteBranch}`;
  const useRebase = getFlagBool(parsed, "rebase") || state.config["pull.rebase"] === "true";
  const nextRes = useRebase
    ? runRebase(
        fetched.nextState,
        syntheticGit(
          "rebase",
          [targetRef],
          getFlagBool(parsed, "autostash") ? { autostash: true } : {},
        ),
      )
    : runMerge(
        fetched.nextState,
        syntheticGit("merge", [targetRef], {
          ...(getFlagBool(parsed, "ff-only") ? { "ff-only": true } : {}),
          ...(getFlagBool(parsed, "no-ff") ? { "no-ff": true } : {}),
        }),
      );
  return {
    ...nextRes,
    lines: [...fetched.lines, ...nextRes.lines],
    events: [...fetched.events, ...nextRes.events],
  };
}

function checkForcePushPolicy(
  state: RepoState,
  next: RepoState,
  remote: RemoteState,
  branch: string,
  remoteTip: string,
  trackingTip: string | undefined,
  parsed: ParsedCommand,
): ExecutionResult | null {
  const rawForce = getFlagBool(parsed, "force");
  const lease = getFlagBool(parsed, "force-with-lease");
  if (!rawForce && !lease) {
    return err(
      state,
      `! [rejected]        ${branch} -> ${branch} (non-fast-forward)\nerror: failed to push some refs to '${remote.url}'`,
      "History diverged from the remote. After intentional local history rewrites, use 'git push --force-with-lease' (never blind --force).",
    );
  }
  if (rawForce && !lease && next.forbidUnsafeForcePush) {
    return err(
      state,
      "PROVIDENCE-GATE: Raw --force push rejected by Heavig Security Policy. Use --force-with-lease to prevent overwriting unseen teammate commits.",
      "Replace -f/--force with --force-with-lease (and optionally --force-if-includes).",
    );
  }
  if (!lease) return null;
  const leaseVal = getFlagString(parsed, "force-with-lease");
  const expected = leaseVal?.includes(":")
    ? resolveRevision(next, leaseVal.split(":")[1] ?? "")
    : trackingTip;
  if (expected !== remoteTip) {
    return err(
      state,
      `! [rejected]        ${branch} -> ${branch} (stale info)\nerror: failed to push some refs to '${remote.url}'`,
      "Remote changed since your last fetch! Run 'git fetch' first to inspect remote commits before retrying --force-with-lease.",
    );
  }
  if (getFlagBool(parsed, "force-if-includes")) {
    const seen =
      next.reflog.some((e) => e.hash === remoteTip) ||
      (next.branchReflogs[branch]?.some((e) => e.hash === remoteTip) ?? false) ||
      trackingTip === remoteTip;
    if (!seen) {
      return err(
        state,
        `! [rejected]        ${branch} -> ${branch} (remote ref updated since checkout)`,
        "Fetch and integrate the remote tip into your local reflog before using --force-if-includes.",
      );
    }
  }
  return null;
}

function commitBranchPush(
  next: RepoState,
  remoteName: string,
  remote: RemoteState,
  branch: string,
  localHash: string,
  remoteTip: string | undefined,
  isFf: boolean,
  opts: { dryRun: boolean; setUpstream: boolean },
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): void {
  if (!opts.dryRun) {
    remote.branches[branch] = localHash;
    remote.tracking[branch] = localHash;
    if (opts.setUpstream) next.branchUpstreams[branch] = `${remoteName}/${branch}`;
  }
  const tag = isFf ? "" : " (forced update)";
  out.push(
    line(
      `${isFf ? "  " : "+ "}${remoteTip ?? "0000000"}..${localHash}  ${branch} -> ${branch}${tag}`,
      isFf ? "success" : "warning",
    ),
  );
  events.push({ type: "remote-synced", remote: remoteName, branch, hash: localHash });
}

function pushOneBranch(
  state: RepoState,
  next: RepoState,
  remoteName: string,
  remote: RemoteState,
  branch: string,
  opts: { dryRun: boolean; setUpstream: boolean },
  parsed: ParsedCommand,
  out: TerminalLine[],
  events: GraphAnimationEvent[],
): ExecutionResult | null {
  const localHash = next.branches[branch];
  if (!localHash) return err(state, `error: src refspec ${branch} does not match any`);
  const remoteTip = remote.branches[branch];
  if (remoteTip === localHash) {
    out.push(line(`Everything up-to-date (${remoteName}/${branch})`, "muted"));
    if (opts.setUpstream && !opts.dryRun) next.branchUpstreams[branch] = `${remoteName}/${branch}`;
    return null;
  }
  const isFf = !remoteTip || isAncestor(next, remoteTip, localHash);
  if (!isFf && remoteTip) {
    const blocked = checkForcePushPolicy(
      state,
      next,
      remote,
      branch,
      remoteTip,
      remote.tracking[branch],
      parsed,
    );
    if (blocked) return blocked;
  }
  commitBranchPush(next, remoteName, remote, branch, localHash, remoteTip, isFf, opts, out, events);
  return null;
}

function pushRemoteTags(
  next: RepoState,
  remote: RemoteState,
  dryRun: boolean,
  out: TerminalLine[],
): void {
  for (const t of Object.keys(next.tags).sort()) {
    const target = next.tags[t]?.target ?? "";
    if (remote.tags[t] === target) continue;
    if (!dryRun) remote.tags[t] = target;
    out.push(line(` * [new tag]         ${t} -> ${t}`, "accent"));
  }
}

function pushDeleteRef(
  state: RepoState,
  next: RepoState,
  remote: RemoteState,
  target: string | undefined,
  dryRun: boolean,
): ExecutionResult {
  if (!target || !remote.branches[target]) {
    return err(state, `error: unable to delete '${target ?? ""}': remote ref does not exist`);
  }
  if (!dryRun) {
    delete remote.branches[target];
    delete remote.tracking[target];
  }
  return ok(dryRun ? state : next, [line(` - [deleted]         ${target}`, "warning")]);
}

export function runPush(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  const remoteName = parsed.args[0] ?? "origin";
  const next = cloneRepoState(state);
  const remote = next.remotes[remoteName];
  if (!remote) return err(state, `fatal: '${remoteName}' does not appear to be a git repository`);
  const dryRun = getFlagBool(parsed, "dry-run");
  const setUpstream = getFlagBool(parsed, "set-upstream");
  if (getFlagBool(parsed, "delete")) {
    return pushDeleteRef(state, next, remote, parsed.args[1], dryRun);
  }

  const pushTags = getFlagBool(parsed, "tags");
  const branches = getFlagBool(parsed, "all")
    ? Object.keys(next.branches).sort()
    : [parsed.args[1] ?? getHeadBranchName(state) ?? ""].filter(Boolean);
  if (branches.length === 0 && !pushTags)
    return err(state, "fatal: You are not currently on a branch. Specify a branch to push.");

  const out: TerminalLine[] = [];
  const events: GraphAnimationEvent[] = [];
  for (const b of branches) {
    const blocked = pushOneBranch(
      state,
      next,
      remoteName,
      remote,
      b,
      { dryRun, setUpstream },
      parsed,
      out,
      events,
    );
    if (blocked) return blocked;
  }
  if (pushTags) pushRemoteTags(next, remote, dryRun, out);
  if (dryRun) out.unshift(line(`To ${remote.url} (dry-run)`, "muted"));
  return ok(dryRun ? state : next, out, dryRun ? [] : events);
}

export function runConfig(state: RepoState, parsed: ParsedCommand): ExecutionResult {
  if (getFlagBool(parsed, "list")) {
    return ok(
      state,
      Object.keys(state.config)
        .sort()
        .map((k) => line(`${k}=${state.config[k] ?? ""}`, "default")),
    );
  }
  const getKey = getFlagString(parsed, "get");
  if (getKey) {
    const val = state.config[getKey.toLowerCase()];
    return val === undefined
      ? { nextState: state, lines: [], exitCode: 1, events: [] }
      : ok(state, [line(val, "default")]);
  }
  const unsetKey = getFlagString(parsed, "unset");
  if (unsetKey) {
    const k = unsetKey.toLowerCase();
    if (isForbiddenKey(k)) return err(state, `error: invalid config key '${k}'`);
    const next = cloneRepoState(state);
    delete next.config[k];
    return ok(next);
  }
  const keyRaw = parsed.args[0];
  if (!keyRaw)
    return err(state, "usage: git config [--list | --get <key> | --unset <key> | <key> <value>]");
  const key = keyRaw.toLowerCase();
  if (isForbiddenKey(key) || !CONFIG_KEY_RE.test(key))
    return err(state, `error: invalid config key '${keyRaw}'`);
  const val = parsed.args[1];
  if (val === undefined) {
    const existing = state.config[key];
    return existing === undefined
      ? { nextState: state, lines: [], exitCode: 1, events: [] }
      : ok(state, [line(existing, "default")]);
  }
  assertSafeKey(key);
  const next = cloneRepoState(state);
  next.config[key] = val;
  return ok(next, [line(`Set ${key} = ${val}`, "success")]);
}
