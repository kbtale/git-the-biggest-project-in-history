import { ALL_VN_SCRIPTS, computeCampaignEnding } from "./scripts";
import type { ChapterVnScript, PlayerStats } from "./types";

export { CHAPTER_GUIDED_STEPS, getActiveGuideStep, type TerminalGuideStep } from "./guided-steps";
export { ALL_VN_SCRIPTS, computeCampaignEnding };

export const DEFAULT_PLAYER_STATS: PlayerStats = { sanity: 5, cynicism: 3, corporate: 1 };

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

export type {
  BackdropId,
  ChapterVnScript,
  CharacterId,
  CharacterPose,
  CharacterPosition,
  EndingSummary,
  MoodId,
  PlayerStats,
  SpeakerId,
  StageCharacter,
  StagePose,
  VnChoiceOption,
  VnChoiceStep,
  VnDialogueStep,
  VnStep,
} from "./types";
