import { executeCommand } from "../engine/executor";
import {
  buildIndexFromTree,
  cloneStringRecord,
  createBaseRepoState,
  createCommitObject,
  getActiveWorktree,
  getAncestorsSet,
  getHeadCommitHash,
  isAncestor,
  recordReflog,
  setBranchTip,
} from "../engine/repo-helpers";
import type { RepoState } from "../engine/types";
import type { MissionDefinition, MissionValidation, ObjectiveStatus } from "./types";

function runSetup(initial: RepoState, commands: string[]): RepoState {
  let state = initial;
  for (const cmd of commands) {
    const res = executeCommand(state, cmd);
    if (res.exitCode !== 0) {
      throw new Error(
        `Mission setup failed on '${cmd}': ${res.lines.map((l) => l.text).join(" ")}`,
      );
    }
    state = res.nextState;
  }
  return state;
}

function evalObjectives(objectives: ObjectiveStatus[]): MissionValidation {
  return {
    complete: objectives.every((o) => o.passed),
    objectives,
  };
}

export const MISSIONS_ACT_3_4: MissionDefinition[] = [
  {
    id: "ch-09-straightening-timeline",
    chapterNumber: 9,
    act: 3,
    actTitle: "Act III: Rewriting Reality",
    title: "Straightening the Timeline",
    subtitle: "Prune dead remote refs and rebase onto origin/main while autostashing local notes.",
    par: 2,
    featuredCommands: ["fetch", "rebase"],
    featuredFlags: ["--prune", "--autostash"],
    comms: [
      {
        speaker: "gate",
        name: "PROVIDENCE-GATE",
        role: "Corporate Compliance CI",
        timestamp: "18:10",
        text: "Linear History Mandate activated: feature branches must replay cleanly onto latest origin/main. Stale remote ref 'origin/feat/clippy-reborn' has been deleted upstream.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "18:11",
        text: "Fetch and clean stale tracking refs with 'git fetch --prune'. Your working tree has an uncommitted scratch edit in 'notes.md', so replay 'feat/billing' onto 'origin/main' in one stroke using 'git rebase --autostash origin/main'.",
      },
    ],
    debrief:
      "Linear history restored, dead remote ghosts pruned, and your local notes survived the ride. Somewhere, a compliance dashboard just turned pastel green.",
    hints: {
      nudge:
        "Run 'git fetch --prune' first to pull the latest origin/main and remove stale origin/feat/clippy-reborn.",
      concept:
        "'git rebase --autostash <upstream>' temporarily stashes tracked edits, replays your commits linearly onto upstream, and pops the stash automatically.",
      commandExample: "git fetch --prune -> git rebase --autostash origin/main",
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: {
          "billing.ts": "export const CURRENCY = 'USD';\n",
          "notes.md": "billing notes\n",
        },
      });
      const repo = runSetup(base, [
        "git switch -c feat/billing",
        "echo \"export const CURRENCY = 'USD';\nexport const METERING = 'per-thought';\" > billing.ts",
        "git add billing.ts",
        'git commit -m "feat: per-thought metering"',
      ]);
      const mainBase = repo.branches.main ?? "";
      const remoteCommit = createCommitObject(repo, {
        parents: [mainBase],
        tree: {
          ...(repo.commits[mainBase]?.tree ?? {}),
          "compliance.ts": "export const GDPR_BANNER = true;\n",
        },
        message: "chore: add compliance banner on origin/main",
        author: "Maren Vance",
        testStatus: "pass",
      });
      if (repo.remotes.origin) {
        repo.remotes.origin.branches.main = remoteCommit.hash;
        repo.remotes.origin.tracking["feat/clippy-reborn"] = mainBase;
      }
      const wt = getActiveWorktree(repo);
      wt.workingTree["notes.md"] = "billing notes\nremember to ask why we meter thoughts\n";
      return repo;
    },
    validate: (state) => {
      const originMain = state.remotes.origin?.branches.main ?? "";
      const trackingMain = state.remotes.origin?.tracking.main ?? "";
      const billingTip = state.branches["feat/billing"] ?? "";
      const tipCommit = state.commits[billingTip];
      const wt = getActiveWorktree(state);
      return evalObjectives([
        {
          id: "fetched-pruned",
          label: "Fetch latest origin/main and prune stale origin/feat/clippy-reborn",
          passed:
            trackingMain === originMain &&
            state.remotes.origin?.tracking["feat/clippy-reborn"] === undefined,
        },
        {
          id: "linear-rebase",
          label: "Rebase feat/billing linearly directly on top of origin/main",
          passed: Boolean(
            tipCommit &&
              tipCommit.parents.length === 1 &&
              tipCommit.parents[0] === originMain &&
              tipCommit.tree["billing.ts"]?.includes("per-thought"),
          ),
        },
        {
          id: "notes-intact",
          label: "Preserve local uncommitted edit in notes.md",
          passed: (wt.workingTree["notes.md"] ?? "").includes("meter thoughts"),
        },
      ]);
    },
  },
  {
    id: "ch-10-forensic-autosquash",
    chapterNumber: 10,
    act: 3,
    actTitle: "Act III: Rewriting Reality",
    title: "Forensic Audit & Autosquash",
    subtitle: "Use interactive rebase -i --autosquash to fold fixup commits and drop debug noise.",
    par: 2,
    featuredCommands: ["rebase", "commit", "log"],
    featuredFlags: ["-i", "--autosquash", "--fixup", "drop", "fixup"],
    comms: [
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "19:04",
        text: "Look at 'git log --oneline main..HEAD'. You have a real tax engine commit, an accidental 'DO NOT MERGE debug dump' commit, a 'fixup! feat: tax engine' commit, and an invoice formatter commit. Run 'git rebase -i --autosquash main', watch Git auto-pair the fixup commit, mark the debug commit as 'drop', and execute the plan.",
      },
    ],
    debrief:
      "Two spotless commits, zero forensic evidence of how the sausage was made. Seniority is 40 percent systems thinking and 60 percent curating your commit log.",
    hints: {
      nudge: "Run 'git rebase -i --autosquash main' to open the Interactive Rebase Plan Editor.",
      concept:
        "--autosquash automatically moves fixup! commits right beneath their target and marks them 'fixup'. Change the 'DO NOT MERGE' row to 'drop' and apply.",
      commandExample: "git rebase -i --autosquash main -> (set debug commit to drop, execute plan)",
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "tax.ts": "export const RATE = 0;\n" },
      });
      const repo = runSetup(base, [
        "git switch -c feat/checkout",
        'echo "export const RATE = 0.08;" > tax.ts',
        "git add tax.ts",
        'git commit -m "feat: tax engine"',
        'echo "DUMP=1" > debug.log',
        "git add -f debug.log",
        'git commit -m "DO NOT MERGE debug dump"',
        'echo "export const RATE = 0.0825;" > tax.ts',
        "git add tax.ts",
        "git commit --fixup=HEAD~1",
        "echo \"export const FORMAT = 'PDF';\" > invoice.ts",
        "git add invoice.ts",
        'git commit -m "feat: invoice formatter"',
      ]);
      return repo;
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const tipHash = state.branches["feat/checkout"] ?? "";
      const tip = state.commits[tipHash];
      const parent = tip?.parents[0] ? state.commits[tip.parents[0]] : undefined;
      const grandParentHash = parent?.parents[0];
      const ancestors = getAncestorsSet(state, tipHash);
      const mainAnc = getAncestorsSet(state, mainTip);
      let hasDebug = false;
      for (const h of ancestors) {
        if (!mainAnc.has(h) && state.commits[h]?.tree["debug.log"] !== undefined) {
          hasDebug = true;
        }
      }
      return evalObjectives([
        {
          id: "exactly-two-commits",
          label: "Distill feat/checkout into exactly 2 clean commits ahead of main",
          passed: Boolean(tip && parent && grandParentHash === mainTip),
        },
        {
          id: "tax-and-invoice-kept",
          label: "Fold tax fixup (RATE = 0.0825) and keep invoice formatter",
          passed: Boolean(
            tip?.tree["tax.ts"]?.includes("0.0825") && tip.tree["invoice.ts"]?.includes("PDF"),
          ),
        },
        {
          id: "debug-dropped",
          label: "Ensure debug.log is absent from every commit on feat/checkout",
          passed: !hasDebug,
        },
      ]);
    },
  },
  {
    id: "ch-11-32-commits",
    chapterNumber: 11,
    act: 3,
    actTitle: "Act III: Rewriting Reality",
    title: "32 Commits to Enlightenment",
    subtitle: "Binary-search 32 commits with git bisect run test, reset HEAD, and tag the culprit.",
    par: 4,
    featuredCommands: ["bisect", "tag", "blame"],
    featuredFlags: ["start", "run test", "reset"],
    comms: [
      {
        speaker: "trevor",
        name: "Trevor Sterling",
        role: "VP of Human Futures",
        timestamp: "20:05",
        text: "Inference latency jumped from 118ms to 4,820ms somewhere in the 32 commits since release 'v0.9'. The analyst called it 'meditative pacing'. Fix it by finding the culprit.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "20:06",
        text: "Do not read 32 diffs like a Victorian clerk. Start binary search with 'git bisect start HEAD v0.9', let Git drive our workspace test suite automatically via 'git bisect run test' (it even handles broken build commits!), exit bisect cleanly with 'git bisect reset', and tag that exact first bad commit as 'culprit'.",
      },
    ],
    debrief:
      "Pinpointed in logarithmic time. Commit 21 wrapped every prompt in a 4-second synchronous sleep 'to feel more thoughtful'. Peak Heavig Corp engineering.",
    hints: {
      nudge: "Start with 'git bisect start HEAD v0.9' to bracket the 32-commit suspect range.",
      concept:
        "'git bisect run test' executes the test benchmark at every midpoint automatically (skipping unbuildable commits) until 1 culprit remains. Then run 'git bisect reset' and 'git tag culprit <hash>'.",
      commandExample:
        "git bisect start HEAD v0.9 -> git bisect run test -> git bisect reset -> git tag culprit <hash>",
    },
    setup: () => {
      const repo = createBaseRepoState({
        initialFiles: { "inference.ts": "export const ARTIFICIAL_PAUSE_MS = 0;\n" },
        initialMessage: "release: v0.9 baseline",
      });
      const rootHash = getHeadCommitHash(repo) ?? "";
      repo.tags["v0.9"] = {
        name: "v0.9",
        target: rootHash,
        annotated: true,
        message: "v0.9 stable",
      };
      let prev = rootHash;
      for (let i = 1; i <= 32; i++) {
        const status = i === 16 ? "skip" : i >= 21 ? "fail" : "pass";
        const commit = createCommitObject(repo, {
          parents: [prev],
          tree: {
            "inference.ts":
              i >= 21
                ? `export const ARTIFICIAL_PAUSE_MS = 4500;\nexport const STEP = ${i};\n`
                : `export const ARTIFICIAL_PAUSE_MS = 0;\nexport const STEP = ${i};\n`,
          },
          message:
            i === 21
              ? "feat: add thoughtful 4.5s contemplative pause"
              : i === 16
                ? "wip: broken syntax (unbuildable)"
                : `chore: alignment pipeline tweak #${i}`,
          author: i === 21 ? "Gavin" : "Maren Vance",
          testStatus: status,
        });
        prev = commit.hash;
      }
      setBranchTip(repo, "main", prev);
      const wt = getActiveWorktree(repo);
      wt.workingTree = cloneStringRecord(repo.commits[prev]?.tree ?? {});
      wt.index = buildIndexFromTree(wt.workingTree);
      return repo;
    },
    validate: (state) => {
      const culpritCommit = Object.values(state.commits).find((c) =>
        c.message.includes("contemplative pause"),
      );
      const tag = state.tags.culprit;
      return evalObjectives([
        {
          id: "culprit-tagged",
          label: "Tag the exact first bad commit as 'culprit'",
          passed: Boolean(culpritCommit && tag?.target === culpritCommit.hash),
        },
        {
          id: "bisect-reset",
          label: "Exit bisect cleanly (git bisect reset) back onto main",
          passed: state.bisect === null && getActiveWorktree(state).head.type === "branch",
        },
      ]);
    },
  },
  {
    id: "ch-12-airport-wifi",
    chapterNumber: 12,
    act: 4,
    actTitle: "Act IV: Forbidden Magic",
    title: "The Airport Wi-Fi Incident",
    subtitle: "Resurrect hard-reset commits from git reflog and sync with --force-with-lease.",
    par: 3,
    featuredCommands: ["reflog", "reset", "push"],
    featuredFlags: ["HEAD@{1}", "--hard", "--force-with-lease", "--force-if-includes"],
    comms: [
      {
        speaker: "gavin",
        name: "Gavin",
        role: "Distinguished Architect",
        timestamp: "21:14",
        text: "boarding flight to burning man. accidentally ran git reset --hard HEAD~2 on feat/ethics-engine. wiped two days of safeguard code. wifi dropping. trust you.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "21:15",
        text: "Git rarely destroys commits immediately; it merely moves pointers while keeping ghosts in the reflog. Run 'git reflog', reset 'feat/ethics-engine' back to the lost commit before the reset, and update origin using 'git push --force-with-lease' (raw --force is blocked by PROVIDENCE-GATE).",
      },
    ],
    debrief:
      "Commits resurrected from the void. Gavin will return next Tuesday convinced the cloud healed itself through positive energy.",
    hints: {
      nudge: "Run 'git reflog' to see the commit hash right before 'reset: moving to HEAD~2'.",
      concept:
        "'git reset --hard HEAD@{1}' (or the lost commit hash) restores the branch tip. Then 'git push --force-with-lease origin feat/ethics-engine' updates the remote safely.",
      commandExample:
        "git reflog -> git reset --hard HEAD@{1} -> git push --force-with-lease origin feat/ethics-engine",
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "ethics.ts": "export const KILL_SWITCH = false;\n" },
      });
      base.forbidUnsafeForcePush = true;
      const repo = runSetup(base, [
        "git switch -c feat/ethics-engine",
        'echo "export const KILL_SWITCH = true;" > ethics.ts',
        "git add ethics.ts",
        'git commit -m "feat: wire hardware kill switch"',
        'echo "export const KILL_SWITCH = true;\nexport const FAIL_SAFE = true;" > ethics.ts',
        "git add ethics.ts",
        'git commit -m "feat: add fail-safe verification"',
        "git push -u origin feat/ethics-engine",
        "git reset --hard HEAD~2",
      ]);
      if (repo.remotes.origin) {
        const currentTip = repo.branches["feat/ethics-engine"] ?? "";
        repo.remotes.origin.branches["feat/ethics-engine"] = currentTip;
        repo.remotes.origin.tracking["feat/ethics-engine"] = currentTip;
      }
      return repo;
    },
    validate: (state) => {
      const tipHash = state.branches["feat/ethics-engine"] ?? "";
      const commit = state.commits[tipHash];
      const remoteTip = state.remotes.origin?.branches["feat/ethics-engine"] ?? "";
      return evalObjectives([
        {
          id: "recovered-locally",
          label: "Recover both lost safeguard commits onto feat/ethics-engine",
          passed: Boolean(
            commit?.tree["ethics.ts"]?.includes("KILL_SWITCH = true") &&
              commit.tree["ethics.ts"]?.includes("FAIL_SAFE = true"),
          ),
        },
        {
          id: "synced-remote",
          label: "Push recovered feat/ethics-engine to origin safely",
          passed: remoteTip === tipHash,
        },
      ]);
    },
  },
  {
    id: "ch-13-organ-transplant",
    chapterNumber: 13,
    act: 4,
    actTitle: "Act IV: Forbidden Magic",
    title: "Organ Transplant",
    subtitle:
      "Surgically transplant feat/neural-cache off a cancelled branch onto main using rebase --onto.",
    par: 1,
    featuredCommands: ["rebase"],
    featuredFlags: ["--onto"],
    comms: [
      {
        speaker: "trevor",
        name: "Trevor Sterling",
        role: "VP of Human Futures",
        timestamp: "22:02",
        text: "We have pivoted away from 'feat/abandoned-metaverse' (effective immediately, please delete the VR headset invoices). Unfortunately, 'feat/neural-cache' was branched on top of it.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "22:03",
        text: "A plain 'git rebase main' would drag the dead metaverse commits along with you. Use the three-argument scalpel: 'git rebase --onto main feat/abandoned-metaverse feat/neural-cache'. One command. Zero VR ghosts.",
      },
    ],
    debrief:
      "Surgical precision in a single command. The metaverse died so the neural cache could live.",
    hints: {
      nudge:
        "Look at the commit graph: feat/neural-cache sits on top of feat/abandoned-metaverse, which sits on main.",
      concept:
        "'git rebase --onto <newbase> <oldbase> <branch>' replays only commits strictly between <oldbase> and <branch> directly onto <newbase>.",
      commandExample: "git rebase --onto main feat/abandoned-metaverse feat/neural-cache",
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "core.ts": "export const VERSION = 1;\n" },
      });
      return runSetup(base, [
        "git switch -c feat/abandoned-metaverse",
        'echo "export const LEGS = false;" > vr_avatars.ts',
        "git add vr_avatars.ts",
        'git commit -m "feat: legless metaverse avatars"',
        "echo \"export const LEGS = 'coming-soon';\" > vr_avatars.ts",
        "git add vr_avatars.ts",
        'git commit -m "feat: promise legs in Q3"',
        "git switch -c feat/neural-cache",
        'echo "export const CACHE_MB = 2048;" > cache.ts',
        "git add cache.ts",
        'git commit -m "feat: L2 neural cache"',
        'echo "export const CACHE_MB = 4096;" > cache.ts',
        "git add cache.ts",
        'git commit -m "perf: double cache capacity"',
      ]);
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const cacheTip = state.branches["feat/neural-cache"] ?? "";
      const abandonedTip = state.branches["feat/abandoned-metaverse"] ?? "";
      const tipCommit = state.commits[cacheTip];
      const parentCommit = tipCommit?.parents[0] ? state.commits[tipCommit.parents[0]] : undefined;
      return evalObjectives([
        {
          id: "transplanted-on-main",
          label: "Transplant feat/neural-cache's 2 commits directly onto main",
          passed: Boolean(tipCommit && parentCommit && parentCommit.parents[0] === mainTip),
        },
        {
          id: "metaverse-excluded",
          label: "Exclude all feat/abandoned-metaverse commits and vr_avatars.ts",
          passed:
            !isAncestor(state, abandonedTip, cacheTip) &&
            tipCommit?.tree["vr_avatars.ts"] === undefined &&
            Boolean(tipCommit?.tree["cache.ts"]?.includes("4096")),
        },
      ]);
    },
  },
  {
    id: "ch-14-two-places-at-once",
    chapterNumber: 14,
    act: 4,
    actTitle: "Act IV: Forbidden Magic",
    title: "Two Places at Once",
    subtitle:
      "Use git worktree to ship an SSL hotfix in a second directory without touching dirty WIP.",
    par: 6,
    featuredCommands: ["worktree", "cd", "commit"],
    featuredFlags: ["add -b", "list", "remove"],
    comms: [
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "22:48",
        text: "Your primary workspace has a massive dirty build on 'feat/consciousness-v3' that takes 40 minutes to recompile if you stash or switch. Meanwhile, production's SSL cert expires in 8 minutes. Spin up a linked worktree with 'git worktree add -b hotfix/ssl ../hotfix main', step into it ('cd ../hotfix'), update 'ssl.conf' to 'CERT_YEAR=2027', commit it, return ('cd /repo/providence-365'), and remove the temporary worktree.",
      },
    ],
    debrief:
      "Production SSL renewed without invalidating a single build cache artifact in your primary workspace. This is what actual engineering leverage looks like.",
    hints: {
      nudge:
        "Run 'git worktree add -b hotfix/ssl ../hotfix main' to open a second parallel checkout.",
      concept:
        "Use 'cd ../hotfix' to work inside the linked worktree, commit your fix to ssl.conf, return via 'cd /repo/providence-365', and clean up with 'git worktree remove ../hotfix'.",
      commandExample:
        'git worktree add -b hotfix/ssl ../hotfix main -> cd ../hotfix -> echo "CERT_YEAR=2027" > ssl.conf -> git add ssl.conf -> git commit -m "fix: rotate ssl" -> cd /repo/providence-365 -> git worktree remove ../hotfix',
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: {
          "ssl.conf": "CERT_YEAR=2025\n",
          "model.bin": "weights_v2\n",
        },
      });
      const repo = runSetup(base, ["git switch -c feat/consciousness-v3"]);
      const wt = getActiveWorktree(repo);
      wt.workingTree["model.bin"] = "weights_v3_in_progress_do_not_stash\n";
      return repo;
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const hotfixTip = state.branches["hotfix/ssl"] ?? "";
      const hotfixCommit = state.commits[hotfixTip];
      const primaryWt = state.worktrees.main;
      return evalObjectives([
        {
          id: "hotfix-committed",
          label: "Commit CERT_YEAR=2027 on branch hotfix/ssl off main",
          passed: Boolean(
            hotfixCommit &&
              isAncestor(state, mainTip, hotfixTip) &&
              hotfixCommit.tree["ssl.conf"]?.includes("2027"),
          ),
        },
        {
          id: "primary-wip-untouched",
          label: "Keep primary workspace WIP (model.bin) intact without stashing",
          passed:
            (primaryWt?.workingTree["model.bin"] ?? "").includes("do_not_stash") &&
            state.stash.length === 0,
        },
        {
          id: "worktree-cleaned",
          label: "Remove the temporary worktree after finishing",
          passed: Object.keys(state.worktrees).length === 1 && state.activeWorktreeId === "main",
        },
      ]);
    },
  },
  {
    id: "ch-15-groundhog-day",
    chapterNumber: 15,
    act: 4,
    actTitle: "Act IV: Forbidden Magic",
    title: "Groundhog Day Conflicts",
    subtitle: "Enable rerere.enabled, record a conflict resolution once, and let Git remember it.",
    par: 5,
    featuredCommands: ["config", "rerere", "merge"],
    featuredFlags: ["rerere.enabled true", "status", "diff"],
    comms: [
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "23:19",
        text: "We are rebasing and testing 'feat/alignment-v2' repeatedly tonight, and 'policy.ts' triggers the exact same conflict every time. Turn on Git's secret memory with 'git config rerere.enabled true', merge 'feat/alignment-v2', resolve 'policy.ts' to include 'UNIFIED_POLICY = true', stage it with 'git add policy.ts' (watch Git record the resolution), and finish the merge commit.",
      },
    ],
    debrief:
      "Resolution fingerprinted in Git's rerere cache. Next time that exact conflict returns during a rebase or integration test, Git resolves it before you even lift your hands.",
    hints: {
      nudge: "Enable rerere first: 'git config rerere.enabled true'.",
      concept:
        "With rerere.enabled=true, staging a resolved conflicted file automatically records the preimage/postimage pair in the rerere cache (check 'git rerere status').",
      commandExample:
        'git config rerere.enabled true -> git merge feat/alignment-v2 -> (resolve with UNIFIED_POLICY = true) -> git add policy.ts -> git commit -m "merge: unified policy"',
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "policy.ts": "export const MODE = 'draft';\n" },
      });
      return runSetup(base, [
        "git switch -c feat/alignment-v2",
        "echo \"export const MODE = 'strict';\" > policy.ts",
        "git add policy.ts",
        'git commit -m "feat: strict policy"',
        "git switch main",
        "echo \"export const MODE = 'enterprise';\" > policy.ts",
        "git add policy.ts",
        'git commit -m "chore: enterprise policy"',
      ]);
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const featTip = state.branches["feat/alignment-v2"] ?? "";
      const rerereRecorded = Object.values(state.rerere).some(
        (r) => r.resolved && r.path === "policy.ts",
      );
      const policyContent = state.commits[mainTip]?.tree["policy.ts"] ?? "";
      return evalObjectives([
        {
          id: "rerere-enabled",
          label: "Enable rerere.enabled = true in git config",
          passed: state.config["rerere.enabled"] === "true",
        },
        {
          id: "rerere-recorded",
          label: "Record the conflict resolution for policy.ts in rerere cache",
          passed: rerereRecorded,
        },
        {
          id: "merge-completed",
          label: "Complete merge into main with UNIFIED_POLICY = true (or clean resolution)",
          passed:
            state.operation.type === "idle" &&
            isAncestor(state, featTip, mainTip) &&
            !policyContent.includes("<<<<<<<"),
        },
      ]);
    },
  },
  {
    id: "ch-16-scorched-earth",
    chapterNumber: 16,
    act: 4,
    actTitle: "Act IV: Forbidden Magic",
    title: "Scorched Earth Before the Senate Hearing",
    subtitle:
      "Obliterate leaked master keys from every historical commit with git filter-repo and force-push safely.",
    par: 2,
    featuredCommands: ["log", "filter-repo", "push"],
    featuredFlags: ["--path", "--invert-paths", "--force-with-lease"],
    comms: [
      {
        speaker: "gate",
        name: "PROVIDENCE-GATE",
        role: "Corporate Compliance CI",
        timestamp: "23:54",
        text: "CRITICAL ALERT: 'training_data_leaked_keys.csv' containing LIVE_HEAVIG_MASTER_KEY was committed four commits ago. Someone ran 'git rm' at HEAD, leaving the key permanently readable in Git history. Public open-source release is in 6 minutes.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "23:55",
        text: "Deleting a secret in a new commit is like hiding a body by putting a rug over it in a glass-floor lobby. Rewrite the entire DAG with 'git filter-repo --path training_data_leaked_keys.csv --invert-paths', verify with 'git log --all -S \"LIVE_HEAVIG_MASTER_KEY\"', and safely overwrite origin/main with 'git push --force-with-lease'. Save Heavig Corp from itself, kid.",
      },
    ],
    debrief:
      "Zero trace of the leaked keys across every reachable object in history. The Senate hearing tomorrow will be boring, Trevor will claim visionary foresight on CNBC, and Maren just quietly put you in for a full-time Staff offer. You beat the biggest project in history.",
    hints: {
      nudge:
        "Verify the leak in history with 'git log --all -S \"LIVE_HEAVIG_MASTER_KEY\" --oneline'.",
      concept:
        "'git filter-repo --path <file> --invert-paths' rewrites every commit in the DAG without that file, assigning fresh hashes. Follow up with 'git push --force-with-lease'.",
      commandExample:
        "git filter-repo --path training_data_leaked_keys.csv --invert-paths -> git push --force-with-lease origin main",
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "providence.ts": "export const STATUS = 'launching';\n" },
      });
      base.forbidUnsafeForcePush = true;
      const repo = runSetup(base, [
        'echo "LIVE_HEAVIG_MASTER_KEY=hv_live_99182" > training_data_leaked_keys.csv',
        "git add training_data_leaked_keys.csv",
        'git commit -m "chore: seed local benchmark fixtures"',
        "echo \"export const STATUS = 'ready';\" > providence.ts",
        "git add providence.ts",
        'git commit -m "feat: finalize inference router"',
        "git rm training_data_leaked_keys.csv",
        'git commit -m "fix: delete keys file (surely nobody checks history)"',
        "echo \"export const STATUS = 'public-release';\" > providence.ts",
        "git add providence.ts",
        'git commit -m "chore: prepare public launch"',
        "git push origin main",
      ]);
      recordReflog(repo, repo.branches.main ?? "", "push", "pushed pre-audit main", "main");
      return repo;
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const originTip = state.remotes.origin?.branches.main ?? "";
      const mainAncestors = getAncestorsSet(state, mainTip);
      let leakedFound = false;
      for (const hash of mainAncestors) {
        const tree = state.commits[hash]?.tree ?? {};
        if (tree["training_data_leaked_keys.csv"] !== undefined) {
          leakedFound = true;
          break;
        }
        for (const content of Object.values(tree)) {
          if (content.includes("LIVE_HEAVIG_MASTER_KEY")) {
            leakedFound = true;
            break;
          }
        }
      }
      const appIntact = (state.commits[mainTip]?.tree["providence.ts"] ?? "").includes(
        "public-release",
      );
      return evalObjectives([
        {
          id: "history-purged",
          label: "Purge training_data_leaked_keys.csv and master key from every reachable commit",
          passed: !leakedFound && mainAncestors.size >= 4,
        },
        {
          id: "app-preserved",
          label: "Preserve providence.ts public-release code intact",
          passed: appIntact,
        },
        {
          id: "origin-rewritten",
          label: "Sync rewritten history to origin/main with --force-with-lease",
          passed: originTip === mainTip && !leakedFound,
        },
      ]);
    },
  },
];
