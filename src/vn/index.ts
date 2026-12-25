import { ALL_VN_SCRIPTS, computeCampaignEnding } from "./scripts";
import {
  type ChapterVnScript,
  type PlayerStats,
  STORY_FLAGS,
  type StoryCondition,
  type StoryFlag,
  type VnStep,
} from "./types";

export { evaluateGitStoryOutcomes, type GitStoryOutcome } from "./git-story-effects";
export { CHAPTER_GUIDED_STEPS, getActiveGuideStep, type TerminalGuideStep } from "./guided-steps";
export { ALL_VN_SCRIPTS, computeCampaignEnding };

export const DEFAULT_PLAYER_STATS: PlayerStats = { sanity: 5, cynicism: 3, corporate: 1 };

const STORY_FLAG_SET: ReadonlySet<string> = new Set(STORY_FLAGS);

export function isStoryFlag(value: unknown): value is StoryFlag {
  return typeof value === "string" && STORY_FLAG_SET.has(value);
}

export function getVnScriptByMissionId(missionId: string): ChapterVnScript | undefined {
  return ALL_VN_SCRIPTS.find((script) => script.missionId === missionId);
}

export function applyStatDelta(current: PlayerStats, delta?: Partial<PlayerStats>): PlayerStats {
  if (!delta) return current;
  const clamp = (val: number) => Math.max(0, Math.min(99, val));
  return {
    sanity: clamp(current.sanity + (delta.sanity ?? 0)),
    cynicism: clamp(current.cynicism + (delta.cynicism ?? 0)),
    corporate: clamp(current.corporate + (delta.corporate ?? 0)),
  };
}

export function addStoryFlag(flags: StoryFlag[], flag?: StoryFlag): StoryFlag[] {
  if (!flag || flags.includes(flag)) return flags;
  return [...flags, flag];
}

export function matchesStoryCondition(
  cond: StoryCondition | undefined,
  stats: PlayerStats,
  flags: readonly StoryFlag[],
): boolean {
  if (!cond) return true;
  switch (cond.kind) {
    case "flag":
      return flags.includes(cond.flag);
    case "not-flag":
      return !flags.includes(cond.flag);
    case "stat-min":
      return stats[cond.stat] >= cond.min;
  }
}

export function resolveStorySteps(
  steps: readonly VnStep[],
  stats: PlayerStats,
  flags: readonly StoryFlag[],
): VnStep[] {
  return steps.filter((step) => matchesStoryCondition(step.when, stats, flags));
}

export {
  checkoutTimelineNode,
  computeStoryGraphLayout,
  createEmptyTimeline,
  deriveRouteBranch,
  isStoryTimelineState,
  type PositionedStoryNode,
  ROUTE_BRANCH_COLORS,
  recordTimelineNode,
  STORY_ENDING_IDS,
  STORY_ROUTE_BRANCHES,
  type StoryEndingId,
  type StoryGraphEdge,
  type StoryGraphLayout,
  type StoryRouteBranch,
  type StoryTimelineInput,
  type StoryTimelineNode,
  type StoryTimelineNodeKind,
  type StoryTimelineState,
} from "./story-timeline";
export type {
  BackdropId,
  ChapterVnScript,
  CharacterId,
  CharacterPose,
  CharacterPosition,
  EndingSummary,
  ExploreHotspotOverride,
  ExplorePickupQuest,
  MoodId,
  PlayerStats,
  SpeakerId,
  StageCharacter,
  StagePose,
  StoryCondition,
  StoryFlag,
  VnChoiceOption,
  VnChoiceStep,
  VnDialogueStep,
  VnExploreStep,
  VnStep,
} from "./types";
export { STORY_FLAGS } from "./types";
