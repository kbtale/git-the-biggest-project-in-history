import { executeCommand } from "../engine/executor";
import {
  buildIndexFromTree,
  cloneStringRecord,
  createBaseRepoState,
  createCommitObject,
  getActiveWorktree,
  getAncestorsSet,
  getHeadBranchName,
  getHeadCommitHash,
  hasConflicts,
  isAncestor,
  recordReflog,
  setBranchTip,
} from "../engine/repo-helpers";
import type { RepoState } from "../engine/types";
import type { MissionDefinition } from "./types";

export function runSetupCommands(initial: RepoState, commands: string[]): RepoState {
  let state = initial;
  for (const cmd of commands) {
    const res = executeCommand(state, cmd);
    if (res.exitCode !== 0) {
      throw new Error(`Setup failed on '${cmd}': ${res.lines.map((l) => l.text).join(" ")}`);
    }
    state = res.nextState;
  }
  return state;
}

function branchCommit(state: RepoState, branch: string) {
  const hash = state.branches[branch];
  return hash ? state.commits[hash] : undefined;
}

function bisectCommitMeta(i: number): { message: string; testStatus: "pass" | "fail" | "skip" } {
  if (i === 21)
    return { message: "feat: add thoughtful 4.5s contemplative pause", testStatus: "fail" };
  if (i === 16) return { message: "wip: broken syntax (unbuildable)", testStatus: "skip" };
  return { message: `chore: alignment pipeline tweak #${i}`, testStatus: i > 21 ? "fail" : "pass" };
}

function setupBisectMission(): RepoState {
  const repo = createBaseRepoState({
    initialFiles: { "inference.ts": "export const ARTIFICIAL_PAUSE_MS = 0;\n" },
    initialMessage: "release: v0.9 baseline",
  });
  const rootHash = getHeadCommitHash(repo) ?? "";
  repo.tags["v0.9"] = { name: "v0.9", target: rootHash, annotated: true, message: "v0.9 stable" };
  let prev = rootHash;
  for (let i = 1; i <= 32; i++) {
    const meta = bisectCommitMeta(i);
    prev = createCommitObject(repo, {
      parents: [prev],
      tree: {
        "inference.ts": `export const ARTIFICIAL_PAUSE_MS = ${i >= 21 ? 4500 : 0};\nexport const STEP = ${i};\n`,
      },
      message: meta.message,
      author: i === 21 ? "Gavin" : "Maren Vance",
      testStatus: meta.testStatus,
    }).hash;
  }
  setBranchTip(repo, "main", prev);
  const wt = getActiveWorktree(repo);
  wt.workingTree = cloneStringRecord(repo.commits[prev]?.tree ?? {});
  wt.index = buildIndexFromTree(wt.workingTree);
  return repo;
}

export const ALL_MISSIONS: MissionDefinition[] = [
  {
    id: "ch-01-day-one",
    chapterNumber: 1,
    act: 1,
    title: "Day One at One Heavig Way",
    par: 3,
    featuredCommands: ["status", "add", "commit", "diff"],
    setup: () => {
      const repo = createBaseRepoState({
        initialFiles: {
          "alignment.ts":
            "export const THRESHOLD = 0.72;\nexport const TIER = 'Sovereign';\nexport const REGION = 'us-west';\nexport const RETRIES = 3;\nexport const TIMEOUT_MS = 4000;\nexport const TELEMETRY = 'silent';\nexport const NOTES = 'standard';\n",
        },
        initialMessage: "chore: bootstrap providence-365",
      });
      getActiveWorktree(repo).workingTree["alignment.ts"] =
        "export const THRESHOLD = 0.94;\nexport const TIER = 'Sovereign';\nexport const REGION = 'us-west';\nexport const RETRIES = 3;\nexport const TIMEOUT_MS = 4000;\nexport const TELEMETRY = 'silent';\nexport const NOTES = 'coffee tastes like warm printer toner';\n";
      return repo;
    },
    validate: (state) => {
      const committed = branchCommit(state, "main")?.tree["alignment.ts"] ?? "";
      const working = getActiveWorktree(state).workingTree["alignment.ts"] ?? "";
      return (
        committed.includes("THRESHOLD = 0.94") &&
        !committed.includes("printer toner") &&
        working.includes("printer toner")
      );
    },
  },
  {
    id: "ch-02-sacred-trunk",
    chapterNumber: 2,
    act: 1,
    title: "The Sacred Trunk",
    par: 4,
    featuredCommands: ["switch", "clean", "add", "commit", "branch"],
    setup: () => {
      const repo = createBaseRepoState({
        initialFiles: { "banner.ts": 'export const BANNER = "PROVIDENCE IS NEVER WRONG";\n' },
      });
      repo.protectedBranches = ["main"];
      repo.requireSignoff = true;
      const wt = getActiveWorktree(repo);
      wt.workingTree["banner.ts"] =
        'export const BANNER = "PROVIDENCE IS STATISTICALLY CONFIDENT";\n';
      wt.workingTree["keynote_draft.tmp"] = "more synergy\n";
      wt.workingTree["scratch.bak"] = "old notes\n";
      return repo;
    },
    validate: (state) => {
      const featureTip = state.branches["fix/ethics-banner"];
      const mainTip = state.branches.main ?? "";
      const commit = featureTip ? state.commits[featureTip] : undefined;
      const wt = getActiveWorktree(state);
      return Boolean(
        featureTip &&
          featureTip !== mainTip &&
          isAncestor(state, mainTip, featureTip) &&
          commit?.tree["banner.ts"]?.includes("STATISTICALLY CONFIDENT") &&
          commit.message.includes("Signed-off-by:") &&
          wt.workingTree["keynote_draft.tmp"] === undefined &&
          wt.workingTree["scratch.bak"] === undefined,
      );
    },
  },
  {
    id: "ch-03-frictionless-alignment",
    chapterNumber: 3,
    act: 1,
    title: "Frictionless Alignment",
    par: 4,
    featuredCommands: ["switch", "merge", "branch", "tag"],
    setup: () =>
      runSetupCommands(
        createBaseRepoState({ initialFiles: { "banner.ts": 'export const BANNER = "OLD";\n' } }),
        [
          "git switch -c fix/ethics-banner",
          'echo "export const BANNER = \\"VERIFIED\\";" > banner.ts',
          "git add banner.ts",
          'git commit -m "fix: align ethics banner"',
        ],
      ),
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const commit = state.commits[mainTip];
      const tag = state.tags["v0.1-alpha"];
      return Boolean(
        commit &&
          commit.parents.length === 2 &&
          commit.tree["banner.ts"]?.includes("VERIFIED") &&
          state.branches["fix/ethics-banner"] === undefined &&
          tag?.annotated &&
          tag.target === mainTip,
      );
    },
  },
  {
    id: "ch-04-conflicting-visions",
    chapterNumber: 4,
    act: 2,
    title: "Conflicting Visions of Humanity",
    par: 3,
    featuredCommands: ["config", "merge", "diff", "add", "commit"],
    setup: () =>
      runSetupCommands(
        createBaseRepoState({
          initialFiles: {
            "pricing.ts": "export const PLAN = 'Bronze';\nexport const AUDIT_LOG = false;\n",
          },
        }),
        [
          "git switch -c feat/sovereign-tier",
          'echo "export const SOVEREIGN_PRICE = 9900;" > pricing.ts',
          "git add pricing.ts",
          'git commit -m "feat: add sovereign subscription tier"',
          "git switch main",
          'echo "export const AUDIT_LOG = true;" > pricing.ts',
          "git add pricing.ts",
          'git commit -m "sec: enforce mandatory audit log"',
        ],
      ),
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const featureTip = state.branches["feat/sovereign-tier"] ?? "";
      const text = state.commits[mainTip]?.tree["pricing.ts"] ?? "";
      return (
        !hasConflicts(state) &&
        state.operation.type === "idle" &&
        isAncestor(state, featureTip, mainTip) &&
        text.includes("SOVEREIGN_PRICE = 9900") &&
        text.includes("AUDIT_LOG = true") &&
        !text.includes("<<<<<<<")
      );
    },
  },
  {
    id: "ch-05-pivot-before-lunch",
    chapterNumber: 5,
    act: 2,
    title: "Pivot Before Lunch",
    par: 6,
    featuredCommands: ["stash", "switch", "commit"],
    setup: () => {
      const repo = runSetupCommands(
        createBaseRepoState({
          initialFiles: {
            "README.md": "PROVIDENCE is in beta.\n",
            "memory.ts": "export const DEPTH = 4;\n",
          },
        }),
        ["git switch -c feat/memory-core"],
      );
      const wt = getActiveWorktree(repo);
      wt.workingTree["memory.ts"] = "export const DEPTH = 128;\n";
      wt.workingTree["schema.sql"] = "CREATE TABLE memories (id INT);\n";
      return repo;
    },
    validate: (state) => {
      const mainReadme = branchCommit(state, "main")?.tree["README.md"] ?? "";
      const wt = getActiveWorktree(state);
      return (
        mainReadme.toLowerCase().includes("inevitable") &&
        getHeadBranchName(state) === "feat/memory-core" &&
        (wt.workingTree["memory.ts"] ?? "").includes("DEPTH = 128") &&
        (wt.workingTree["schema.sql"] ?? "").includes("CREATE TABLE memories") &&
        state.stash.length === 0
      );
    },
  },
  {
    id: "ch-06-plucking-the-needle",
    chapterNumber: 6,
    act: 2,
    title: "Plucking the Needle",
    par: 2,
    featuredCommands: ["log", "cherry-pick"],
    setup: () =>
      runSetupCommands(
        createBaseRepoState({
          initialFiles: {
            "runtime.ts": "export const WORKER_MEMORY_MB = 512;\n",
            "voice.ts": "export const SARCASM = 0;\n",
          },
        }),
        [
          "git switch -c exp/sentience-v2",
          'echo "export const SARCASM = 11;" > voice.ts',
          "git add voice.ts",
          'git commit -m "exp: crank sarcasm to 11"',
          'echo "export const WORKER_MEMORY_MB = 512;\nexport const OOM_GUARD = true;" > runtime.ts',
          "git add runtime.ts",
          'git commit -m "fix: enable OOM_GUARD for inference workers"',
          'echo "export const SARCASM = 99;" > voice.ts',
          "git add voice.ts",
          'git commit -m "exp: unhinged monologue mode"',
          "git switch main",
        ],
      ),
    validate: (state) => {
      const commit = branchCommit(state, "main");
      return Boolean(
        commit?.tree["runtime.ts"]?.includes("OOM_GUARD = true") &&
          commit.tree["voice.ts"]?.includes("SARCASM = 0") &&
          commit.message.includes("cherry picked from commit"),
      );
    },
  },
  {
    id: "ch-07-keynote-merge",
    chapterNumber: 7,
    act: 2,
    title: "The Keynote Merge",
    par: 2,
    featuredCommands: ["log", "revert", "push"],
    setup: () =>
      runSetupCommands(
        createBaseRepoState({
          initialFiles: { "telemetry.ts": "export const COLLECT_KEYSTROKES = false;\n" },
        }),
        [
          "git switch -c feat/mandatory-telemetry",
          'echo "export const COLLECT_KEYSTROKES = true;" > telemetry.ts',
          "git add telemetry.ts",
          'git commit -m "feat: collect all user keystrokes for synergy"',
          "git switch main",
          'git merge --no-ff feat/mandatory-telemetry -m "Merge feat/mandatory-telemetry live on stage"',
          "git push origin main",
        ],
      ),
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const originTip = state.remotes.origin?.branches.main ?? "";
      const mergeCommit = Object.values(state.commits).find((c) => c.parents.length === 2);
      const telemetry = state.commits[mainTip]?.tree["telemetry.ts"] ?? "";
      return Boolean(
        mergeCommit &&
          isAncestor(state, mergeCommit.hash, mainTip) &&
          telemetry.includes("COLLECT_KEYSTROKES = false") &&
          originTip === mainTip &&
          mainTip !== mergeCommit.hash,
      );
    },
  },
  {
    id: "ch-08-selective-amnesia",
    chapterNumber: 8,
    act: 3,
    title: "Selective Amnesia",
    par: 4,
    featuredCommands: ["reset", "rm", "restore", "commit"],
    setup: () =>
      runSetupCommands(
        createBaseRepoState({
          initialFiles: { "auth.ts": "export const AUTH = 'none';\n" },
          gitignore: [".env.local"],
        }),
        [
          "git switch -c feat/auth",
          "echo \"export const AUTH = 'passkey';\" > auth.ts",
          'echo "LOCAL_PORT=9000" > .env.local',
          "git add -f auth.ts .env.local",
          'git commit -m "wip: auth and accidentally env"',
          'echo "console.log(123)" > debug.ts',
          "git add debug.ts",
          'git commit -m "wip: temporary debug"',
        ],
      ),
    validate: (state) => {
      const commit = branchCommit(state, "feat/auth");
      const mainTip = state.branches.main ?? "";
      const wt = getActiveWorktree(state);
      return Boolean(
        commit &&
          commit.parents[0] === mainTip &&
          commit.tree["auth.ts"]?.includes("passkey") &&
          commit.tree["debug.ts"] === undefined &&
          commit.tree[".env.local"] === undefined &&
          (wt.workingTree[".env.local"] ?? "").includes("LOCAL_PORT=9000"),
      );
    },
  },
  {
    id: "ch-09-straightening-timeline",
    chapterNumber: 9,
    act: 3,
    title: "Straightening the Timeline",
    par: 2,
    featuredCommands: ["fetch", "rebase"],
    setup: () => {
      const repo = runSetupCommands(
        createBaseRepoState({
          initialFiles: {
            "billing.ts": "export const CURRENCY = 'USD';\n",
            "notes.md": "billing notes\n",
          },
        }),
        [
          "git switch -c feat/billing",
          "echo \"export const CURRENCY = 'USD';\nexport const METERING = 'per-thought';\" > billing.ts",
          "git add billing.ts",
          'git commit -m "feat: per-thought metering"',
        ],
      );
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
      getActiveWorktree(repo).workingTree["notes.md"] =
        "billing notes\nremember to ask why we meter thoughts\n";
      return repo;
    },
    validate: (state) => {
      const originMain = state.remotes.origin?.branches.main ?? "";
      const tipCommit = branchCommit(state, "feat/billing");
      return Boolean(
        state.remotes.origin?.tracking.main === originMain &&
          state.remotes.origin?.tracking["feat/clippy-reborn"] === undefined &&
          tipCommit &&
          tipCommit.parents.length === 1 &&
          tipCommit.parents[0] === originMain &&
          tipCommit.tree["billing.ts"]?.includes("per-thought") &&
          (getActiveWorktree(state).workingTree["notes.md"] ?? "").includes("meter thoughts"),
      );
    },
  },
  {
    id: "ch-10-forensic-autosquash",
    chapterNumber: 10,
    act: 3,
    title: "Forensic Audit & Autosquash",
    par: 2,
    featuredCommands: ["rebase", "commit", "log"],
    setup: () =>
      runSetupCommands(
        createBaseRepoState({ initialFiles: { "tax.ts": "export const RATE = 0;\n" } }),
        [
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
        ],
      ),
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const tipHash = state.branches["feat/checkout"] ?? "";
      const tip = state.commits[tipHash];
      const parent = tip?.parents[0] ? state.commits[tip.parents[0]] : undefined;
      const mainAnc = getAncestorsSet(state, mainTip);
      const hasDebug = [...getAncestorsSet(state, tipHash)].some(
        (h) => !mainAnc.has(h) && state.commits[h]?.tree["debug.log"] !== undefined,
      );
      return Boolean(
        tip &&
          parent?.parents[0] === mainTip &&
          tip.tree["tax.ts"]?.includes("0.0825") &&
          tip.tree["invoice.ts"]?.includes("PDF") &&
          !hasDebug,
      );
    },
  },
  {
    id: "ch-11-32-commits",
    chapterNumber: 11,
    act: 3,
    title: "32 Commits to Enlightenment",
    par: 4,
    featuredCommands: ["bisect", "tag", "blame"],
    setup: setupBisectMission,
    validate: (state) => {
      const culprit = Object.values(state.commits).find((c) =>
        c.message.includes("contemplative pause"),
      );
      return Boolean(
        culprit &&
          state.tags.culprit?.target === culprit.hash &&
          state.bisect === null &&
          getActiveWorktree(state).head.type === "branch",
      );
    },
  },
  {
    id: "ch-12-airport-wifi",
    chapterNumber: 12,
    act: 4,
    title: "The Airport Wi-Fi Incident",
    par: 3,
    featuredCommands: ["reflog", "reset", "push"],
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "ethics.ts": "export const KILL_SWITCH = false;\n" },
      });
      base.forbidUnsafeForcePush = true;
      const repo = runSetupCommands(base, [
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
        const tip = repo.branches["feat/ethics-engine"] ?? "";
        repo.remotes.origin.branches["feat/ethics-engine"] = tip;
        repo.remotes.origin.tracking["feat/ethics-engine"] = tip;
      }
      return repo;
    },
    validate: (state) => {
      const tipHash = state.branches["feat/ethics-engine"] ?? "";
      const commit = state.commits[tipHash];
      return Boolean(
        commit?.tree["ethics.ts"]?.includes("KILL_SWITCH = true") &&
          commit.tree["ethics.ts"]?.includes("FAIL_SAFE = true") &&
          state.remotes.origin?.branches["feat/ethics-engine"] === tipHash,
      );
    },
  },
  {
    id: "ch-13-organ-transplant",
    chapterNumber: 13,
    act: 4,
    title: "Organ Transplant",
    par: 1,
    featuredCommands: ["rebase"],
    setup: () =>
      runSetupCommands(
        createBaseRepoState({ initialFiles: { "core.ts": "export const VERSION = 1;\n" } }),
        [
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
        ],
      ),
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const cacheTip = state.branches["feat/neural-cache"] ?? "";
      const abandonedTip = state.branches["feat/abandoned-metaverse"] ?? "";
      const tip = state.commits[cacheTip];
      const parent = tip?.parents[0] ? state.commits[tip.parents[0]] : undefined;
      return Boolean(
        tip &&
          parent?.parents[0] === mainTip &&
          !isAncestor(state, abandonedTip, cacheTip) &&
          tip.tree["vr_avatars.ts"] === undefined &&
          tip.tree["cache.ts"]?.includes("4096"),
      );
    },
  },
  {
    id: "ch-14-two-places-at-once",
    chapterNumber: 14,
    act: 4,
    title: "Two Places at Once",
    par: 6,
    featuredCommands: ["worktree", "cd", "commit"],
    setup: () => {
      const repo = runSetupCommands(
        createBaseRepoState({
          initialFiles: { "ssl.conf": "CERT_YEAR=2025\n", "model.bin": "weights_v2\n" },
        }),
        ["git switch -c feat/consciousness-v3"],
      );
      getActiveWorktree(repo).workingTree["model.bin"] = "weights_v3_in_progress_do_not_stash\n";
      return repo;
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const hotfixTip = state.branches["hotfix/ssl"] ?? "";
      const hotfixCommit = state.commits[hotfixTip];
      return Boolean(
        hotfixCommit &&
          isAncestor(state, mainTip, hotfixTip) &&
          hotfixCommit.tree["ssl.conf"]?.includes("2027") &&
          (state.worktrees.main?.workingTree["model.bin"] ?? "").includes("do_not_stash") &&
          state.stash.length === 0 &&
          Object.keys(state.worktrees).length === 1 &&
          state.activeWorktreeId === "main",
      );
    },
  },
  {
    id: "ch-15-groundhog-day",
    chapterNumber: 15,
    act: 4,
    title: "Groundhog Day Conflicts",
    par: 5,
    featuredCommands: ["config", "rerere", "merge"],
    setup: () =>
      runSetupCommands(
        createBaseRepoState({ initialFiles: { "policy.ts": "export const MODE = 'draft';\n" } }),
        [
          "git switch -c feat/alignment-v2",
          "echo \"export const MODE = 'strict';\" > policy.ts",
          "git add policy.ts",
          'git commit -m "feat: strict policy"',
          "git switch main",
          "echo \"export const MODE = 'enterprise';\" > policy.ts",
          "git add policy.ts",
          'git commit -m "chore: enterprise policy"',
        ],
      ),
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const featTip = state.branches["feat/alignment-v2"] ?? "";
      const policyContent = state.commits[mainTip]?.tree["policy.ts"] ?? "";
      return (
        state.config["rerere.enabled"] === "true" &&
        Object.values(state.rerere).some((r) => r.resolved && r.path === "policy.ts") &&
        state.operation.type === "idle" &&
        isAncestor(state, featTip, mainTip) &&
        !policyContent.includes("<<<<<<<")
      );
    },
  },
  {
    id: "ch-16-scorched-earth",
    chapterNumber: 16,
    act: 4,
    title: "Scorched Earth Before the Senate Hearing",
    par: 2,
    featuredCommands: ["log", "filter-repo", "push"],
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "providence.ts": "export const STATUS = 'launching';\n" },
      });
      base.forbidUnsafeForcePush = true;
      const repo = runSetupCommands(base, [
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
      const ancestors = getAncestorsSet(state, mainTip);
      const leaked = [...ancestors].some((hash) => {
        const tree = state.commits[hash]?.tree ?? {};
        return (
          tree["training_data_leaked_keys.csv"] !== undefined ||
          Object.values(tree).some((v) => v.includes("LIVE_HEAVIG_MASTER_KEY"))
        );
      });
      return (
        !leaked &&
        ancestors.size >= 4 &&
        (state.commits[mainTip]?.tree["providence.ts"] ?? "").includes("public-release") &&
        originTip === mainTip
      );
    },
  },
];
