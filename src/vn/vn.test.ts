import { describe, expect, it } from "vitest";
import { ALL_MISSIONS } from "../campaign";
import {
  ALL_VN_SCRIPTS,
  applyStatDelta,
  CHAPTER_GUIDED_STEPS,
  computeCampaignEnding,
  DEFAULT_PLAYER_STATS,
  getVnScriptByMissionId,
} from "./index";

describe("visual novel campaign scripts", () => {
  it("provides a complete branching script for every campaign mission", () => {
    expect(ALL_VN_SCRIPTS.length).toBe(ALL_MISSIONS.length);
    for (const mission of ALL_MISSIONS) {
      const script = getVnScriptByMissionId(mission.id);
      expect(script, `Missing VN script for ${mission.id}`).toBeDefined();
      if (!script) continue;

      expect(script.intro.length).toBeGreaterThan(1);
      expect(script.outro.length).toBeGreaterThan(0);
      expect(script.terminal.title.length).toBeGreaterThan(3);
      expect(script.terminal.investigationBrief.length).toBeGreaterThan(10);
      expect(script.terminal.commandGuidance.length).toBeGreaterThan(5);

      const choices = script.intro.filter((step) => step.kind === "choice");
      expect(choices.length, `${mission.id} should include at least one VN choice`).toBeGreaterThan(
        0,
      );
      for (const choice of choices) {
        if (choice.kind !== "choice") continue;
        expect(choice.options.length).toBeGreaterThanOrEqual(2);
        for (const opt of choice.options) {
          expect(opt.label.length).toBeGreaterThan(0);
          expect(opt.reply.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("contains zero em dashes or double-slash separators and provides guided steps for every chapter", () => {
    const serialized = JSON.stringify(ALL_VN_SCRIPTS);
    expect(serialized.includes("\u2014")).toBe(false);
    expect(serialized.includes(" // ")).toBe(false);
    for (const mission of ALL_MISSIONS) {
      expect(CHAPTER_GUIDED_STEPS[mission.id]?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it("clamps player stats safely and resolves all three campaign endings", () => {
    const bumped = applyStatDelta(DEFAULT_PLAYER_STATS, { sanity: 200, cynicism: -50 });
    expect(bumped.sanity).toBe(99);
    expect(bumped.cynicism).toBe(0);

    expect(computeCampaignEnding({ sanity: 5, cynicism: 2, corporate: 10 }).id).toBe(
      "vp-alignment",
    );
    expect(computeCampaignEnding({ sanity: 4, cynicism: 12, corporate: 1 }).id).toBe(
      "whistleblower",
    );
    expect(computeCampaignEnding({ sanity: 10, cynicism: 5, corporate: 3 }).id).toBe(
      "basement-ghost",
    );
  });
});
