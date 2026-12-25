import type { RepoState } from "../engine/types";
import type { PlayerStats, StoryFlag } from "./types";

export interface GitStoryOutcome {
  flag: StoryFlag;
  statDelta?: Partial<PlayerStats>;
  timelineLabel: string;
}

type OutcomeEvaluator = (repo: RepoState, history: readonly string[]) => GitStoryOutcome | null;

const NO_VERIFY_SHORT_RE = /\s-n\b/;
const NO_FF_RE = /--no-ff\b/;
const REVERT_MAINLINE_RE = /\bgit\s+revert\b.*-m\s*1\b/;
const REBASE_INTERACTIVE_RE = /\bgit\s+rebase\b.*(?:\s-i\b|--interactive\b|--autosquash\b)/;
const REFLOG_CMD_RE = /\bgit\s+reflog\b/;

function mainCommit(repo: RepoState) {
  const hash = repo.branches.main;
  return hash ? repo.commits[hash] : undefined;
}

const MISSION_EVALUATORS: Record<string, OutcomeEvaluator> = {
  "ch-02-sacred-trunk": (_repo, history) =>
    history.some((c) => c.includes("--no-verify") || NO_VERIFY_SHORT_RE.test(c))
      ? {
          flag: "bypassed-gate",
          statDelta: { corporate: 1, cynicism: 1 },
          timelineLabel: "Skipped hook with --no-verify",
        }
      : null,
  "ch-03-frictionless-alignment": (repo, history) => {
    const tip = mainCommit(repo);
    return tip && tip.parents.length === 2 && history.some((c) => NO_FF_RE.test(c))
      ? {
          flag: "clean-merge-purist",
          statDelta: { sanity: 1 },
          timelineLabel: "Preserved merge commit with --no-ff",
        }
      : null;
  },
  "ch-04-conflicting-visions": (repo) => {
    const pricing = mainCommit(repo)?.tree["pricing.ts"] ?? "";
    return pricing.includes("SOVEREIGN_PRICE") && pricing.includes("AUDIT_LOG = true")
      ? {
          flag: "brokered-peace",
          statDelta: { sanity: 1 },
          timelineLabel: "Kept pricing and audit log in merge",
        }
      : null;
  },
  "ch-07-keynote-merge": (_repo, history) =>
    history.some((c) => REVERT_MAINLINE_RE.test(c))
      ? {
          flag: "clean-revert-hero",
          statDelta: { sanity: 2 },
          timelineLabel: "Reverted keynote merge with -m 1",
        }
      : null,
  "ch-10-forensic-autosquash": (_repo, history) =>
    history.some((c) => REBASE_INTERACTIVE_RE.test(c))
      ? {
          flag: "history-surgeon",
          statDelta: { sanity: 1 },
          timelineLabel: "Squashed history with rebase -i",
        }
      : null,
  "ch-12-airport-wifi": (_repo, history) =>
    history.some((c) => REFLOG_CMD_RE.test(c))
      ? {
          flag: "reflog-archaeologist",
          statDelta: { sanity: 2 },
          timelineLabel: "Recovered lost commits via reflog",
        }
      : null,
};

export function evaluateGitStoryOutcomes(
  missionId: string,
  repo: RepoState,
  commandHistory: readonly string[],
): GitStoryOutcome[] {
  const evaluator = MISSION_EVALUATORS[missionId];
  if (!evaluator) return [];
  const outcome = evaluator(repo, commandHistory);
  return outcome ? [outcome] : [];
}
