import { describe, expect, it } from "vitest";
import { loadCampaignProgress, mergeChapterRecord, saveCampaignProgress } from "./progress";

describe("campaign progress persistence", () => {
  it("saves and restores validated campaign progress and rejects tampered payloads", () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    const saved = saveCampaignProgress(
      {
        activeMissionId: "ch-04-conflicting-visions",
        unlockAll: false,
        completed: { "ch-01-day-one": { stars: 3, bestCommands: 2 } },
      },
      mockStorage,
    );
    expect(saved).toBe(true);

    const loaded = loadCampaignProgress("ch-01-day-one", mockStorage);
    expect(loaded.activeMissionId).toBe("ch-04-conflicting-visions");
    expect(loaded.unlockAll).toBe(false);
    expect(loaded.completed["ch-01-day-one"]?.stars).toBe(3);

    store.set(
      "heavig.providence.progress.v1",
      JSON.stringify({
        activeMissionId: "ch-01",
        unlockAll: true,
        completed: { bad: { stars: 99 } },
      }),
    );
    const fallback = loadCampaignProgress("ch-01-day-one", mockStorage);
    expect(fallback.completed).toEqual({});

    expect(mergeChapterRecord({ stars: 2, bestCommands: 5 }, 3, 3)).toEqual({
      stars: 3,
      bestCommands: 3,
    });
    expect(mergeChapterRecord({ stars: 3, bestCommands: 2 }, 1, 8)).toEqual({
      stars: 3,
      bestCommands: 2,
    });
  });
});
