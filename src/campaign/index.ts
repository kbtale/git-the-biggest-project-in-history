import {
  createBaseRepoState,
  createCommitObject,
  getHeadCommitHash,
  setBranchTip,
} from "../engine/repo-helpers";
import { ALL_MISSIONS, runSetupCommands } from "./missions";
import type { ActNumber, MissionDefinition, ParRating, SandboxPreset } from "./types";

export const ACT_TITLES: Record<ActNumber, string> = {
  1: "Act I: Onboarding Into the Singularity",
  2: "Act II: Launch Week Incidents",
  3: "Act III: Rewriting Reality",
  4: "Act IV: Forbidden Magic",
};

export { ALL_MISSIONS };

export function getMissionById(id: string): MissionDefinition | undefined {
  return ALL_MISSIONS.find((m) => m.id === id);
}

export function calculateParRating(commandCount: number, par: number): ParRating {
  if (commandCount <= par) return { stars: 3, rank: "Git Wizard" };
  if (commandCount <= par + 2) return { stars: 2, rank: "Staff Engineer" };
  return { stars: 1, rank: "Merged" };
}

export const SANDBOX_PRESETS: SandboxPreset[] = [
  {
    id: "sandbox-clean",
    name: "Fresh Monolith",
    description:
      "Clean heavig/providence-365 repo with origin remote ready for any Git experiment.",
    setup: () =>
      createBaseRepoState({
        initialFiles: {
          "README.md": "# heavig/providence-365 Sandbox\nBreak history safely here.\n",
          "engine.ts": "export const MODE = 'sandbox';\n",
        },
      }),
  },
  {
    id: "sandbox-diverged",
    name: "Diverged Branches",
    description: "main and feat/experiment have diverged with conflicting edits on config.ts.",
    setup: () =>
      runSetupCommands(
        createBaseRepoState({ initialFiles: { "config.ts": "export const LIMIT = 10;\n" } }),
        [
          "git switch -c feat/experiment",
          'echo "export const LIMIT = 999;" > config.ts',
          "git add config.ts",
          'git commit -m "feat: unlimited mode"',
          "git switch main",
          'echo "export const LIMIT = 50;" > config.ts',
          "git add config.ts",
          'git commit -m "chore: raise limit to 50"',
        ],
      ),
  },
  {
    id: "sandbox-bisect",
    name: "24-Commit Bisect Range",
    description: "Tag v1.0 followed by 24 commits where commit #15 introduces a failing test.",
    setup: () => {
      const repo = createBaseRepoState({ initialFiles: { "perf.ts": "export const MS = 50;\n" } });
      const root = getHeadCommitHash(repo) ?? "";
      repo.tags["v1.0"] = { name: "v1.0", target: root, annotated: true, message: "v1.0" };
      let prev = root;
      for (let i = 1; i <= 24; i++) {
        prev = createCommitObject(repo, {
          parents: [prev],
          tree: { "perf.ts": `export const MS = ${i >= 15 ? 4200 : 50};\n` },
          message: `chore: iteration ${i}`,
          testStatus: i >= 15 ? "fail" : "pass",
        }).hash;
      }
      setBranchTip(repo, "main", prev);
      return repo;
    },
  },
  {
    id: "sandbox-reflog",
    name: "Reflog Recovery Lab",
    description:
      "A branch that was just hard-reset 2 commits back, with lost commits waiting in reflog.",
    setup: () =>
      runSetupCommands(
        createBaseRepoState({ initialFiles: { "core.ts": "export const V = 0;\n" } }),
        [
          'echo "export const V = 1;" > core.ts',
          "git add core.ts",
          'git commit -m "feat: stage 1"',
          'echo "export const V = 2;" > core.ts',
          "git add core.ts",
          'git commit -m "feat: stage 2"',
          "git reset --hard HEAD~2",
        ],
      ),
  },
  {
    id: "sandbox-disaster-drill",
    name: "Friday 4:55 PM Disaster Lab",
    description:
      "Test hard resets, detached HEAD commits, force pushes, and reflog rescues with zero risk.",
    setup: () =>
      runSetupCommands(
        createBaseRepoState({
          initialFiles: { "release.ts": "export const VERSION = '1.0.0';\n" },
        }),
        [
          "echo \"export const VERSION = '1.0.1';\" > release.ts",
          "git add release.ts",
          'git commit -m "fix: patch prod timeout"',
          "git switch -c feat/risky-hotfix",
          "echo \"export const VERSION = '1.0.2-hotfix';\" > release.ts",
          "git add release.ts",
          'git commit -m "feat: friday hotfix"',
          "git switch main",
        ],
      ),
  },
];

export type { ActNumber, MissionDefinition, ParRating, SandboxPreset } from "./types";
