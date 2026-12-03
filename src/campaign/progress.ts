import { isForbiddenKey } from "../security/safe-keys";
import { safeReadStorage, safeWriteStorage } from "../security/safe-storage";
import type { PlayerStats } from "../vn/types";

export interface SavedChapterRecord {
  stars: 1 | 2 | 3;
  bestCommands: number;
}

export interface CampaignProgress {
  activeMissionId: string;
  unlockAll: boolean;
  completed: Record<string, SavedChapterRecord>;
  stats?: PlayerStats;
}

const PROGRESS_KEY = "heavig.providence.progress.v1";

function isBoundedStat(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 99;
}

function isPlayerStats(value: unknown): value is PlayerStats {
  if (typeof value !== "object" || value === null) return false;
  const obj = value as Record<string, unknown>;
  return isBoundedStat(obj.sanity) && isBoundedStat(obj.cynicism) && isBoundedStat(obj.corporate);
}

function isSavedRecord(value: unknown): value is SavedChapterRecord {
  if (typeof value !== "object" || value === null) return false;
  const obj = value as Record<string, unknown>;
  return (
    (obj.stars === 1 || obj.stars === 2 || obj.stars === 3) &&
    typeof obj.bestCommands === "number" &&
    Number.isInteger(obj.bestCommands) &&
    obj.bestCommands >= 0 &&
    obj.bestCommands < 10000
  );
}

function isCampaignProgress(value: unknown): value is CampaignProgress {
  if (typeof value !== "object" || value === null) return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj.activeMissionId !== "string" || typeof obj.unlockAll !== "boolean") return false;
  if (typeof obj.completed !== "object" || obj.completed === null) return false;
  if (obj.stats !== undefined && !isPlayerStats(obj.stats)) return false;
  const comp = obj.completed as Record<string, unknown>;
  for (const key of Object.keys(comp)) {
    if (isForbiddenKey(key)) return false;
    if (!isSavedRecord(comp[key])) return false;
  }
  return true;
}

export function loadCampaignProgress(
  defaultMissionId: string,
  storage?: Pick<Storage, "getItem"> | null,
): CampaignProgress {
  const fallback: CampaignProgress = {
    activeMissionId: defaultMissionId,
    unlockAll: true,
    completed: {},
  };
  return safeReadStorage(PROGRESS_KEY, isCampaignProgress, fallback, storage);
}

export function saveCampaignProgress(
  progress: CampaignProgress,
  storage?: Pick<Storage, "setItem"> | null,
): boolean {
  return safeWriteStorage(PROGRESS_KEY, progress, storage);
}

export function mergeChapterRecord(
  existing: SavedChapterRecord | undefined,
  stars: 1 | 2 | 3,
  commands: number,
): SavedChapterRecord {
  if (!existing) {
    return { stars, bestCommands: commands };
  }
  return {
    stars: Math.max(existing.stars, stars) as 1 | 2 | 3,
    bestCommands: Math.min(existing.bestCommands, commands),
  };
}
