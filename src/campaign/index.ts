import { executeCommand } from "../engine/executor";
import {
  createBaseRepoState,
  createCommitObject,
  getHeadCommitHash,
  setBranchTip,
} from "../engine/repo-helpers";
import type { RepoState } from "../engine/types";
import { MISSIONS_ACT_1_2 } from "./missions-act1-2";
import { MISSIONS_ACT_3_4 } from "./missions-act3-4";
import type { MissionDefinition, ParRating, SandboxPreset } from "./types";

export const ALL_MISSIONS: MissionDefinition[] = [...MISSIONS_ACT_1_2, ...MISSIONS_ACT_3_4];

export function getMissionById(id: string): MissionDefinition | undefined {
  return ALL_MISSIONS.find((m) => m.id === id);
}

export function calculateParRating(commandCount: number, par: number): ParRating {
  if (commandCount <= par) {
    return { stars: 3, rank: "Git Wizard" };
  }
  if (commandCount <= par + 2) {
    return { stars: 2, rank: "Staff Engineer" };
  }
  return { stars: 1, rank: "Merged" };
}

function seedCommands(initial: RepoState, commands: string[]): RepoState {
  let state = initial;
  for (const cmd of commands) {
    const res = executeCommand(state, cmd);
    if (res.exitCode !== 0) break;
    state = res.nextState;
  }
  return state;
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
      seedCommands(
        createBaseRepoState({
          initialFiles: { "config.ts": "export const LIMIT = 10;\n" },
        }),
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
        const c = createCommitObject(repo, {
          parents: [prev],
          tree: { "perf.ts": `export const MS = ${i >= 15 ? 4200 : 50};\n` },
          message: `chore: iteration ${i}`,
          testStatus: i >= 15 ? "fail" : "pass",
        });
        prev = c.hash;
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
      seedCommands(createBaseRepoState({ initialFiles: { "core.ts": "export const V = 0;\n" } }), [
        'echo "export const V = 1;" > core.ts',
        "git add core.ts",
        'git commit -m "feat: stage 1"',
        'echo "export const V = 2;" > core.ts',
        "git add core.ts",
        'git commit -m "feat: stage 2"',
        "git reset --hard HEAD~2",
      ]),
  },
];

export type {
  ActNumber,
  CommsMessage,
  HintLadder,
  MissionDefinition,
  MissionValidation,
  ObjectiveStatus,
  ParRating,
  SandboxPreset,
  SpeakerId,
} from "./types";
