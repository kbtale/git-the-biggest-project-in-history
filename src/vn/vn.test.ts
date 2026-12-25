import { describe, expect, it } from "vitest";
import { ALL_MISSIONS } from "../campaign";
import {
  ALL_VN_SCRIPTS,
  addStoryFlag,
  applyStatDelta,
  CHAPTER_GUIDED_STEPS,
  computeCampaignEnding,
  DEFAULT_PLAYER_STATS,
  getVnScriptByMissionId,
  resolveStorySteps,
} from "./index";

function assertMissionScript(missionId: string) {
  const script = getVnScriptByMissionId(missionId);
  expect(script, `Missing VN script for ${missionId}`).toBeDefined();
  if (!script) return;
  expect(script.intro.length).toBeGreaterThan(1);
  expect(script.outro.length).toBeGreaterThan(0);
  const choices = script.intro.filter((step) => step.kind === "choice");
  expect(choices.length, `${missionId} should include at least one VN choice`).toBeGreaterThan(0);
  for (const choice of choices) {
    if (choice.kind !== "choice") continue;
    expect(choice.options.length).toBeGreaterThanOrEqual(2);
    for (const opt of choice.options) {
      expect(opt.label.length).toBeGreaterThan(0);
      expect(opt.reply.length).toBeGreaterThan(0);
    }
  }
}

describe("visual novel campaign scripts", () => {
  it("provides a complete branching script for every campaign mission", () => {
    expect(ALL_VN_SCRIPTS.length).toBe(ALL_MISSIONS.length);
    for (const mission of ALL_MISSIONS) assertMissionScript(mission.id);
  });

  it("contains zero em dashes or double-slash separators and provides guided steps for every chapter", () => {
    const serialized = JSON.stringify(ALL_VN_SCRIPTS);
    expect(serialized.includes("\u2014")).toBe(false);
    expect(serialized.includes(" // ")).toBe(false);
    for (const mission of ALL_MISSIONS) {
      expect(CHAPTER_GUIDED_STEPS[mission.id]?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it("propagates persistent story flags across chapters into reactive dialogue callbacks", () => {
    const ch3 = getVnScriptByMissionId("ch-03-frictionless-alignment");
    const ch2 = getVnScriptByMissionId("ch-02-sacred-trunk");
    const ch16 = getVnScriptByMissionId("ch-16-scorched-earth");
    expect(ch3 && ch2 && ch16).toBeTruthy();
    if (!ch3 || !ch2 || !ch16) return;

    const flatteredIntro = resolveStorySteps(
      ch3.intro,
      DEFAULT_PLAYER_STATS,
      addStoryFlag([], "flattered-trevor"),
    );
    expect(
      flatteredIntro.some(
        (s) => s.kind === "dialogue" && s.ripple === "Trevor remembers your Day 1 flattery",
      ),
    ).toBe(true);

    const roastedIntro = resolveStorySteps(
      ch3.intro,
      DEFAULT_PLAYER_STATS,
      addStoryFlag([], "roasted-trevor"),
    );
    expect(
      roastedIntro.some(
        (s) => s.kind === "dialogue" && s.ripple === "Trevor remembers your Day 1 healthcare jab",
      ),
    ).toBe(true);

    const bypassOutro = resolveStorySteps(
      ch2.outro,
      DEFAULT_PLAYER_STATS,
      addStoryFlag([], "bypassed-gate"),
    );
    expect(
      bypassOutro.some((s) => s.kind === "dialogue" && s.text.includes("--NO-VERIFY BYPASS")),
    ).toBe(true);

    expect(ch16.outro.some((s) => s.kind === "choice")).toBe(true);

    const exploreChapters = ALL_VN_SCRIPTS.filter((sc) =>
      sc.intro.some((st) => st.kind === "explore"),
    ).map((sc) => sc.missionId);
    expect(exploreChapters).toEqual([
      "ch-01-day-one",
      "ch-02-sacred-trunk",
      "ch-04-conflicting-visions",
      "ch-06-plucking-the-needle",
      "ch-12-airport-wifi",
      "ch-16-scorched-earth",
    ]);

    const memoOutro = resolveStorySteps(
      ch16.outro,
      DEFAULT_PLAYER_STATS,
      addStoryFlag([], "found-sovereign-memo"),
    );
    expect(
      memoOutro.some(
        (s) =>
          s.kind === "dialogue" &&
          s.ripple === "Found Trevor's hidden memo on the Capitol Press Bench",
      ),
    ).toBe(true);
  });

  it("clamps player stats safely and resolves all four campaign endings with recap", () => {
    const bumped = applyStatDelta(DEFAULT_PLAYER_STATS, { sanity: 200, cynicism: -50 });
    expect(bumped.sanity).toBe(99);
    expect(bumped.cynicism).toBe(0);

    const vp = computeCampaignEnding({ sanity: 5, cynicism: 2, corporate: 10 }, [
      "flattered-trevor",
      "negotiated-equity",
      "found-sovereign-memo",
    ]);
    expect(vp.id).toBe("vp-alignment");
    expect(vp.recap.length).toBe(3);

    expect(
      computeCampaignEnding({ sanity: 4, cynicism: 12, corporate: 1 }, ["exposed-heavig"]).id,
    ).toBe("whistleblower");
    expect(
      computeCampaignEnding({ sanity: 15, cynicism: 5, corporate: 3 }, ["brokered-peace"]).id,
    ).toBe("clean-legend");
    expect(
      computeCampaignEnding({ sanity: 6, cynicism: 4, corporate: 3 }, [
        "clean-revert-hero",
        "history-surgeon",
      ]).id,
    ).toBe("clean-legend");
    expect(computeCampaignEnding({ sanity: 10, cynicism: 5, corporate: 3 }, []).id).toBe(
      "basement-ghost",
    );

    const ch7 = getVnScriptByMissionId("ch-07-keynote-merge");
    expect(ch7).toBeDefined();
    if (!ch7) return;
    const vaultIntro = resolveStorySteps(
      ch7.intro,
      DEFAULT_PLAYER_STATS,
      addStoryFlag([], "route-vault-audit"),
    );
    expect(
      vaultIntro.some((s) => s.kind === "dialogue" && s.ripple === "Cold Vault route from Ch. 6"),
    ).toBe(true);
    const keynoteIntro = resolveStorySteps(ch7.intro, DEFAULT_PLAYER_STATS, []);
    expect(keynoteIntro.some((s) => s.kind === "dialogue" && s.backdrop === "keynote-stage")).toBe(
      true,
    );
  });
});
