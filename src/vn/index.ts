import { VN_SCRIPTS_ACT_1_2 } from "./scripts-act1-2";
import { computeCampaignEnding, VN_SCRIPTS_ACT_3_4 } from "./scripts-act3-4";
import type { ChapterVnScript, PlayerStats } from "./types";

export * from "./guided-steps";
export * from "./types";
export { computeCampaignEnding };

export const ALL_VN_SCRIPTS: ChapterVnScript[] = [...VN_SCRIPTS_ACT_1_2, ...VN_SCRIPTS_ACT_3_4];

export const DEFAULT_PLAYER_STATS: PlayerStats = {
  sanity: 5,
  cynicism: 3,
  corporate: 1,
};

export function getVnScriptByMissionId(missionId: string): ChapterVnScript | undefined {
  return ALL_VN_SCRIPTS.find((script) => script.missionId === missionId);
}

export function applyStatDelta(current: PlayerStats, delta?: Partial<PlayerStats>): PlayerStats {
  if (!delta) return current;
  return {
    sanity: Math.max(0, Math.min(99, current.sanity + (delta.sanity ?? 0))),
    cynicism: Math.max(0, Math.min(99, current.cynicism + (delta.cynicism ?? 0))),
    corporate: Math.max(0, Math.min(99, current.corporate + (delta.corporate ?? 0))),
  };
}
