import { executeCommand } from "../engine/executor";
import {
  createBaseRepoState,
  createCommitObject,
  getActiveWorktree,
  getAncestorsSet,
  getHeadBranchName,
  getHeadCommitHash,
  hasConflicts,
  isAncestor,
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

export const MISSIONS_ACT_1_2: MissionDefinition[] = [
  {
    id: "ch-01-day-one",
    chapterNumber: 1,
    act: 1,
    actTitle: "Act I: Onboarding Into the Singularity",
    title: "Day One at One Heavig Way",
    subtitle: "Stage one hunk cleanly and keep your private thoughts out of the future of mankind.",
    par: 3,
    featuredCommands: ["status", "add", "commit", "diff"],
    featuredFlags: ["-sb", "-p", "--amend", "--no-edit"],
    comms: [
      {
        speaker: "trevor",
        name: "Trevor Sterling",
        role: "VP of Human Futures",
        timestamp: "09:01",
        text: "Welcome to Project PROVIDENCE. By Q4 this monorepo will supersede human ambiguity and monetize clarity across three subscription tiers. Please commit the alignment threshold update before the investor livestream.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "09:02",
        text: "Translation: someone gave you push access to a trillion-dollar hype engine and forgot to revoke it. Your edit in alignment.ts has two separate hunks: the real threshold change at the top, and your sarcastic coffee note at the bottom. Stage only the threshold hunk with 'git add -p alignment.ts' (leave the note unstaged) and commit it.",
      },
    ],
    debrief:
      "Cleanly staged. Marketing will tell Forbes the consciousness engine gained 4 percent empathy today. You and I know you changed a single integer.",
    hints: {
      nudge:
        "Inspect the file first with 'git status -sb' and 'git diff'. Notice there are two distinct changed hunks in alignment.ts.",
      concept:
        "'git add -p' lets you stage individual diff hunks while leaving unrelated edits safely in your working tree.",
      commandExample:
        'git add -p alignment.ts  (select only hunk 1) -> git commit -m "feat: calibrate alignment threshold"',
    },
    setup: () => {
      const repo = createBaseRepoState({
        initialFiles: {
          "alignment.ts":
            "export const THRESHOLD = 0.72;\nexport const TIER = 'Sovereign';\nexport const REGION = 'us-west';\nexport const RETRIES = 3;\nexport const TIMEOUT_MS = 4000;\nexport const TELEMETRY = 'silent';\nexport const NOTES = 'standard';\n",
        },
        initialMessage: "chore: bootstrap providence-365",
      });
      const wt = getActiveWorktree(repo);
      wt.workingTree["alignment.ts"] =
        "export const THRESHOLD = 0.94;\nexport const TIER = 'Sovereign';\nexport const REGION = 'us-west';\nexport const RETRIES = 3;\nexport const TIMEOUT_MS = 4000;\nexport const TELEMETRY = 'silent';\nexport const NOTES = 'coffee tastes like warm printer toner';\n";
      return repo;
    },
    validate: (state) => {
      const tipHash = state.branches.main ?? "";
      const tip = state.commits[tipHash];
      const committedContent = tip?.tree["alignment.ts"] ?? "";
      const workingContent = getActiveWorktree(state).workingTree["alignment.ts"] ?? "";
      return evalObjectives([
        {
          id: "threshold-committed",
          label: "Commit THRESHOLD = 0.94 on main",
          passed: committedContent.includes("THRESHOLD = 0.94"),
        },
        {
          id: "note-excluded",
          label: "Keep the printer-toner coffee note out of the commit",
          passed: !committedContent.includes("printer toner"),
        },
        {
          id: "note-preserved",
          label: "Preserve the unstaged note in your working tree",
          passed: workingContent.includes("printer toner"),
        },
      ]);
    },
  },
  {
    id: "ch-02-sacred-trunk",
    chapterNumber: 2,
    act: 1,
    actTitle: "Act I: Onboarding Into the Singularity",
    title: "The Sacred Trunk",
    subtitle: "Branch off protected main, clean untracked clutter, and sign your work for Legal.",
    par: 4,
    featuredCommands: ["switch", "clean", "add", "commit", "branch"],
    featuredFlags: ["-c", "-nd", "-fd", "-s", "-vv"],
    comms: [
      {
        speaker: "gate",
        name: "PROVIDENCE-GATE",
        role: "Corporate Compliance CI",
        timestamp: "10:14",
        text: "Policy 4.2 enforced: direct commits to 'main' are prohibited. All commits must include a Legal Signed-off-by trailer (-s) to transfer philosophical liability to the author.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "10:15",
        text: "Nothing says 'dawn of superintelligence' like a mandatory DCO trailer. Create branch 'fix/ethics-banner', scrub the leftover untracked temp files with 'git clean -fd' (preview with -nd first if you value your sanity), and commit banner.ts with -s.",
      },
    ],
    debrief:
      "Legal is thrilled. You have formally signed your name to a 14-word disclaimer banner while remaining an intern.",
    hints: {
      nudge: "Try 'git status -sb' to see the untracked junk files and modified banner.ts.",
      concept:
        "Use 'git switch -c <branch>' to branch off main, 'git clean -fd' to delete untracked junk, and 'git commit -s -m ...' for Signed-off-by.",
      commandExample:
        'git switch -c fix/ethics-banner -> git clean -fd -> git add banner.ts -> git commit -s -m "fix: tone down omnipotence claim"',
    },
    setup: () => {
      const repo = createBaseRepoState({
        initialFiles: {
          "banner.ts": 'export const BANNER = "PROVIDENCE IS NEVER WRONG";\n',
        },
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
      return evalObjectives([
        {
          id: "branch-created",
          label: "Create branch fix/ethics-banner ahead of main",
          passed: Boolean(
            featureTip && featureTip !== mainTip && isAncestor(state, mainTip, featureTip),
          ),
        },
        {
          id: "banner-committed",
          label: "Commit the updated banner.ts with Signed-off-by (-s)",
          passed: Boolean(
            commit?.tree["banner.ts"]?.includes("STATISTICALLY CONFIDENT") &&
              commit.message.includes("Signed-off-by:"),
          ),
        },
        {
          id: "workspace-clean",
          label: "Remove untracked clutter (keynote_draft.tmp and scratch.bak)",
          passed:
            wt.workingTree["keynote_draft.tmp"] === undefined &&
            wt.workingTree["scratch.bak"] === undefined,
        },
      ]);
    },
  },
  {
    id: "ch-03-frictionless-alignment",
    chapterNumber: 3,
    act: 1,
    actTitle: "Act I: Onboarding Into the Singularity",
    title: "Frictionless Alignment",
    subtitle:
      "Merge with an explicit audit trail (--no-ff), prune the old branch, and tag the release.",
    par: 4,
    featuredCommands: ["switch", "merge", "branch", "tag"],
    featuredFlags: ["-", "--no-ff", "-d", "-a", "-m"],
    comms: [
      {
        speaker: "trevor",
        name: "Trevor Sterling",
        role: "VP of Human Futures",
        timestamp: "11:40",
        text: "The board loves the revised disclaimer. Merge 'fix/ethics-banner' into 'main', preserve a true two-parent merge commit so auditors see a feature bubble on our slide deck, delete the merged branch, and stamp an annotated tag 'v0.1-alpha'.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "11:41",
        text: "A fast-forward merge would hide the branch bubble and ruin Trevor's slide. Use '--no-ff' to force a real merge commit, clean up with 'git branch -d', and create an annotated tag with 'git tag -a v0.1-alpha -m ...'.",
      },
    ],
    debrief:
      "A pristine merge bubble and an annotated tag. Three VPs are already taking credit for your commit graph in the quarterly newsletter.",
    hints: {
      nudge: "Switch to main first (try 'git switch main' or 'git switch -').",
      concept:
        "'git merge --no-ff <branch>' creates a 2-parent merge commit even when fast-forward is possible. Annotated tags require '-a' and '-m'.",
      commandExample:
        'git switch main -> git merge --no-ff fix/ethics-banner -> git branch -d fix/ethics-banner -> git tag -a v0.1-alpha -m "alpha release"',
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "banner.ts": 'export const BANNER = "OLD";\n' },
      });
      return runSetup(base, [
        "git switch -c fix/ethics-banner",
        'echo "export const BANNER = \\"VERIFIED\\";" > banner.ts',
        "git add banner.ts",
        'git commit -m "fix: align ethics banner"',
      ]);
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const commit = state.commits[mainTip];
      const tag = state.tags["v0.1-alpha"];
      return evalObjectives([
        {
          id: "merge-commit",
          label: "Merge fix/ethics-banner into main as a 2-parent merge commit (--no-ff)",
          passed: Boolean(
            commit && commit.parents.length === 2 && commit.tree["banner.ts"]?.includes("VERIFIED"),
          ),
        },
        {
          id: "branch-deleted",
          label: "Delete the merged fix/ethics-banner branch",
          passed: state.branches["fix/ethics-banner"] === undefined,
        },
        {
          id: "annotated-tag",
          label: "Create annotated tag v0.1-alpha pointing at main",
          passed: Boolean(tag?.annotated && tag.target === mainTip),
        },
      ]);
    },
  },
  {
    id: "ch-04-conflicting-visions",
    chapterNumber: 4,
    act: 2,
    actTitle: "Act II: Launch Week Incidents",
    title: "Conflicting Visions of Humanity",
    subtitle:
      "Resolve a three-way merge conflict on pricing.ts without losing either team's requirement.",
    par: 3,
    featuredCommands: ["config", "merge", "diff", "add", "commit"],
    featuredFlags: ["merge.conflictstyle zdiff3", "--staged", "--ours", "--theirs"],
    comms: [
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "13:05",
        text: "Both 'main' and 'feat/sovereign-tier' rewrote pricing.ts. Sales insists on keeping 'SOVEREIGN_PRICE = 9900' from the feature branch; Security insists on keeping 'AUDIT_LOG = true' from main. Tip: set 'git config merge.conflictstyle zdiff3' first if you want to see the common ancestor inside the conflict.",
      },
    ],
    debrief:
      "You preserved both the nine-thousand-dollar subscription tier and the audit trail proving we charged it. Corporate harmony achieved.",
    hints: {
      nudge: "Run 'git merge feat/sovereign-tier'. A conflict will trigger on pricing.ts.",
      concept:
        "Use the Conflict Resolver overlay (or 'resolve pricing.ts --both'), make sure BOTH SOVEREIGN_PRICE = 9900 and AUDIT_LOG = true are present, then 'git add pricing.ts' and 'git commit'.",
      commandExample:
        'git merge feat/sovereign-tier -> (keep both lines in resolver) -> git add pricing.ts -> git commit -m "merge: sovereign tier with audit log"',
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: {
          "pricing.ts": "export const PLAN = 'Bronze';\nexport const AUDIT_LOG = false;\n",
        },
      });
      return runSetup(base, [
        "git switch -c feat/sovereign-tier",
        'echo "export const SOVEREIGN_PRICE = 9900;" > pricing.ts',
        "git add pricing.ts",
        'git commit -m "feat: add sovereign subscription tier"',
        "git switch main",
        'echo "export const AUDIT_LOG = true;" > pricing.ts',
        "git add pricing.ts",
        'git commit -m "sec: enforce mandatory audit log"',
      ]);
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const featureTip = state.branches["feat/sovereign-tier"] ?? "";
      const commit = state.commits[mainTip];
      const text = commit?.tree["pricing.ts"] ?? "";
      return evalObjectives([
        {
          id: "merged-history",
          label: "Complete merge of feat/sovereign-tier into main with no conflicts",
          passed:
            !hasConflicts(state) &&
            state.operation.type === "idle" &&
            isAncestor(state, featureTip, mainTip),
        },
        {
          id: "keep-both",
          label: "Preserve both SOVEREIGN_PRICE = 9900 and AUDIT_LOG = true in pricing.ts",
          passed:
            text.includes("SOVEREIGN_PRICE = 9900") &&
            text.includes("AUDIT_LOG = true") &&
            !text.includes("<<<<<<<"),
        },
      ]);
    },
  },
  {
    id: "ch-05-pivot-before-lunch",
    chapterNumber: 5,
    act: 2,
    actTitle: "Act II: Launch Week Incidents",
    title: "Pivot Before Lunch",
    subtitle:
      "Stash dirty tracked AND untracked WIP, ship an urgent hotfix on main, then restore your state.",
    par: 6,
    featuredCommands: ["stash", "switch", "commit"],
    featuredFlags: ["push -u -m", "pop", "-"],
    comms: [
      {
        speaker: "trevor",
        name: "Trevor Sterling",
        role: "VP of Human Futures",
        timestamp: "14:18",
        text: "Emergency. Our README still says 'beta' instead of 'inevitable'. Drop whatever you are refactoring, commit a fix to README.md on 'main' immediately, and do not lose your unfinished memory-core schema.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "14:19",
        text: "Careful: plain 'git stash' ignores untracked files, and your new 'schema.sql' is untracked. Use 'git stash push -u -m \"wip\"' so both your tracked edit and schema.sql come along safely. Ship the README update on main, switch back with 'git switch -', and 'git stash pop'.",
      },
    ],
    debrief:
      "The README now declares our product inevitable, and your half-finished neural schema survived untouched. Priorities at One Heavig Way remain crystal clear.",
    hints: {
      nudge: "Run 'git status -sb' to see both modified memory.ts and untracked schema.sql.",
      concept:
        "'git stash push -u' stashes untracked files as well as tracked modifications. Use 'git stash pop' after returning to feat/memory-core.",
      commandExample:
        'git stash push -u -m "wip" -> git switch main -> echo "PROVIDENCE is inevitable" > README.md -> git add README.md -> git commit -m "docs: inevitable" -> git switch - -> git stash pop',
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: {
          "README.md": "PROVIDENCE is in beta.\n",
          "memory.ts": "export const DEPTH = 4;\n",
        },
      });
      const repo = runSetup(base, ["git switch -c feat/memory-core"]);
      const wt = getActiveWorktree(repo);
      wt.workingTree["memory.ts"] = "export const DEPTH = 128;\n";
      wt.workingTree["schema.sql"] = "CREATE TABLE memories (id INT);\n";
      return repo;
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const mainReadme = state.commits[mainTip]?.tree["README.md"] ?? "";
      const wt = getActiveWorktree(state);
      return evalObjectives([
        {
          id: "main-updated",
          label: "Commit updated README.md (mentioning 'inevitable') on main",
          passed: mainReadme.toLowerCase().includes("inevitable"),
        },
        {
          id: "back-on-feature",
          label: "Return HEAD to branch feat/memory-core",
          passed: getHeadBranchName(state) === "feat/memory-core",
        },
        {
          id: "wip-restored",
          label: "Restore both memory.ts (DEPTH = 128) and schema.sql with empty stash",
          passed:
            (wt.workingTree["memory.ts"] ?? "").includes("DEPTH = 128") &&
            (wt.workingTree["schema.sql"] ?? "").includes("CREATE TABLE memories") &&
            state.stash.length === 0,
        },
      ]);
    },
  },
  {
    id: "ch-06-plucking-the-needle",
    chapterNumber: 6,
    act: 2,
    actTitle: "Act II: Launch Week Incidents",
    title: "Plucking the Needle",
    subtitle:
      "Use pickaxe search (log -S) to find one life-saving patch and cherry-pick -x it onto main.",
    par: 2,
    featuredCommands: ["log", "cherry-pick"],
    featuredFlags: ["--all", "--oneline", "-S", "-x"],
    comms: [
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "15:22",
        text: "Gavin's 'exp/sentience-v2' branch has four commits: three attempts to teach the model sarcasm, and one genuine fix adding 'OOM_GUARD = true'. Production is bleeding RAM. Find the exact commit using 'git log --all -S \"OOM_GUARD\" --oneline' and pull ONLY that commit onto main with 'git cherry-pick -x <hash>'.",
      },
    ],
    debrief:
      "RAM usage stabilized, and the model still cannot tell jokes. Honestly, a win on both fronts.",
    hints: {
      nudge: "Search all branches with 'git log --all -S \"OOM_GUARD\" --oneline'.",
      concept:
        "'git cherry-pick -x <hash>' copies a single commit onto the current branch and records its origin hash in the commit message.",
      commandExample: 'git log --all -S "OOM_GUARD" --oneline -> git cherry-pick -x <hash>',
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: {
          "runtime.ts": "export const WORKER_MEMORY_MB = 512;\n",
          "voice.ts": "export const SARCASM = 0;\n",
        },
      });
      return runSetup(base, [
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
      ]);
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const commit = state.commits[mainTip];
      return evalObjectives([
        {
          id: "oom-guard",
          label: "Apply OOM_GUARD = true onto main",
          passed: Boolean(commit?.tree["runtime.ts"]?.includes("OOM_GUARD = true")),
        },
        {
          id: "no-sarcasm",
          label: "Keep the unhinged sarcasm commits out of main",
          passed: Boolean(commit?.tree["voice.ts"]?.includes("SARCASM = 0")),
        },
        {
          id: "origin-recorded",
          label: "Record origin reference via cherry-pick -x",
          passed: Boolean(commit?.message.includes("cherry picked from commit")),
        },
      ]);
    },
  },
  {
    id: "ch-07-keynote-merge",
    chapterNumber: 7,
    act: 2,
    actTitle: "Act II: Launch Week Incidents",
    title: "The Keynote Merge",
    subtitle:
      "Safely revert a public merge commit (-m 1) on origin/main without rewriting shared history.",
    par: 2,
    featuredCommands: ["log", "revert", "push"],
    featuredFlags: ["--merges", "-m 1"],
    comms: [
      {
        speaker: "trevor",
        name: "Trevor Sterling",
        role: "VP of Human Futures",
        timestamp: "16:58",
        text: "I merged 'feat/mandatory-telemetry' live on stage and pushed to origin/main. Apparently European regulators are calling our legal hotline. Undo it, and do not rewrite shared history.",
      },
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "16:59",
        text: "Welcome to one of Git's classic traps: reverting a 2-parent merge commit fails unless you tell Git which parent is the mainline trunk. Inspect 'git log --oneline --merges', run 'git revert -m 1 <merge-hash>', and 'git push' to origin.",
      },
    ],
    debrief:
      "Telemetry is back off, shared history is unbroken, and Brussels has lowered the threat level from existential to merely litigious.",
    hints: {
      nudge: "Find the merge commit hash with 'git log --oneline --merges'.",
      concept:
        "'git revert -m 1 <merge-hash>' creates a new inverse commit undoing the side branch relative to parent 1 (main), then push normally.",
      commandExample: "git revert -m 1 HEAD -> git push",
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: {
          "telemetry.ts": "export const COLLECT_KEYSTROKES = false;\n",
        },
      });
      return runSetup(base, [
        "git switch -c feat/mandatory-telemetry",
        'echo "export const COLLECT_KEYSTROKES = true;" > telemetry.ts',
        "git add telemetry.ts",
        'git commit -m "feat: collect all user keystrokes for synergy"',
        "git switch main",
        'git merge --no-ff feat/mandatory-telemetry -m "Merge feat/mandatory-telemetry live on stage"',
        "git push origin main",
      ]);
    },
    validate: (state) => {
      const mainTip = state.branches.main ?? "";
      const originTip = state.remotes.origin?.branches.main ?? "";
      const mergeCommit = Object.values(state.commits).find((c) => c.parents.length === 2);
      const tipTree = state.commits[mainTip]?.tree ?? {};
      return evalObjectives([
        {
          id: "history-preserved",
          label: "Preserve original public merge commit in main ancestry",
          passed: Boolean(mergeCommit && isAncestor(state, mergeCommit.hash, mainTip)),
        },
        {
          id: "telemetry-reverted",
          label: "Restore COLLECT_KEYSTROKES = false via revert commit",
          passed: (tipTree["telemetry.ts"] ?? "").includes("COLLECT_KEYSTROKES = false"),
        },
        {
          id: "pushed-origin",
          label: "Push the revert commit to origin/main",
          passed: originTip === mainTip && mainTip !== mergeCommit?.hash,
        },
      ]);
    },
  },
  {
    id: "ch-08-selective-amnesia",
    chapterNumber: 8,
    act: 3,
    actTitle: "Act III: Rewriting Reality",
    title: "Selective Amnesia",
    subtitle: "Rewind local mistakes with reset --soft and untrack .env.local with rm --cached.",
    par: 4,
    featuredCommands: ["reset", "rm", "restore", "commit"],
    featuredFlags: ["--soft", "--mixed", "--cached", "--staged"],
    comms: [
      {
        speaker: "maren",
        name: "Maren Vance",
        role: "Principal Engineer",
        timestamp: "17:42",
        text: "Good news: you haven't pushed 'feat/auth' yet. Bad news: your last two commits added 'debug.ts' and tracked your personal '.env.local'. Rewind those two local commits with 'git reset --soft HEAD~2', untrack '.env.local' with 'git rm --cached .env.local' (keep it on disk!), remove 'debug.ts', and make one clean commit containing only auth.ts.",
      },
    ],
    debrief:
      "One crisp commit, zero debug junk, and your local environment file never leaves your workstation. History is whatever you say it is, as long as you haven't pushed.",
    hints: {
      nudge: "Check 'git log --oneline' to see the two messy commits ahead of main.",
      concept:
        "'git reset --soft HEAD~2' moves the branch back 2 commits while keeping all changes staged. 'git rm --cached .env.local' removes it from Git while keeping it on disk.",
      commandExample:
        'git reset --soft HEAD~2 -> git rm --cached .env.local -> git rm debug.ts -> git commit -m "feat: clean auth module"',
    },
    setup: () => {
      const base = createBaseRepoState({
        initialFiles: { "auth.ts": "export const AUTH = 'none';\n" },
        gitignore: [".env.local"],
      });
      return runSetup(base, [
        "git switch -c feat/auth",
        "echo \"export const AUTH = 'passkey';\" > auth.ts",
        'echo "LOCAL_PORT=9000" > .env.local',
        "git add -f auth.ts .env.local",
        'git commit -m "wip: auth and accidentally env"',
        'echo "console.log(123)" > debug.ts',
        "git add debug.ts",
        'git commit -m "wip: temporary debug"',
      ]);
    },
    validate: (state) => {
      const authTip = state.branches["feat/auth"] ?? "";
      const mainTip = state.branches.main ?? "";
      const commit = state.commits[authTip];
      const wt = getActiveWorktree(state);
      return evalObjectives([
        {
          id: "single-clean-commit",
          label: "Collapse feat/auth into 1 clean commit directly on top of main",
          passed: Boolean(commit && commit.parents[0] === mainTip),
        },
        {
          id: "auth-kept",
          label: "Keep AUTH = 'passkey' in auth.ts and exclude debug.ts",
          passed: Boolean(
            commit?.tree["auth.ts"]?.includes("passkey") && commit.tree["debug.ts"] === undefined,
          ),
        },
        {
          id: "env-untracked-on-disk",
          label: "Untrack .env.local from Git while preserving it on disk",
          passed:
            commit?.tree[".env.local"] === undefined &&
            (wt.workingTree[".env.local"] ?? "").includes("LOCAL_PORT=9000"),
        },
      ]);
    },
  },
];

export function countCommitsBetween(state: RepoState, base: string, tip: string): number {
  const baseAnc = getAncestorsSet(state, base);
  const tipAnc = getAncestorsSet(state, tip);
  let count = 0;
  for (const h of tipAnc) {
    if (!baseAnc.has(h)) count++;
  }
  return count;
}

export function createSimpleCommit(
  state: RepoState,
  branch: string,
  file: string,
  content: string,
  message: string,
): string {
  const parent = state.branches[branch] ?? getHeadCommitHash(state) ?? "";
  const parentTree = state.commits[parent]?.tree ?? {};
  const nextCommit = createCommitObject(state, {
    parents: parent ? [parent] : [],
    tree: { ...parentTree, [file]: content },
    message,
    testStatus: "pass",
  });
  setBranchTip(state, branch, nextCommit.hash);
  return nextCommit.hash;
}
