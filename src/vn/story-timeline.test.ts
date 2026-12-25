import { describe, expect, it } from "vitest";
import {
  checkoutTimelineNode,
  computeStoryGraphLayout,
  createEmptyTimeline,
  deriveRouteBranch,
  isStoryTimelineState,
  recordTimelineNode,
} from "./story-timeline";

const BASE_STATS = { sanity: 5, cynicism: 3, corporate: 1 };

describe("story timeline DAG state", () => {
  it("records chapters, choices, and endings while deduplicating identical head beats", () => {
    let tl = createEmptyTimeline();
    tl = recordTimelineNode(tl, {
      missionId: "ch-01-day-one",
      chapterNumber: 1,
      label: "Ch. 1: Day One",
      kind: "chapter",
      stats: BASE_STATS,
      flags: [],
    });
    const firstHead = tl.headId;
    tl = recordTimelineNode(tl, {
      missionId: "ch-01-day-one",
      chapterNumber: 1,
      label: "Ch. 1: Day One",
      kind: "chapter",
      stats: { sanity: 6, cynicism: 3, corporate: 1 },
      flags: ["roasted-trevor"],
    });
    expect(tl.nodes).toHaveLength(1);
    expect(tl.headId).toBe(firstHead);
    expect(tl.nodes[0]?.stats.sanity).toBe(6);

    tl = recordTimelineNode(tl, {
      missionId: "ch-16-senate-hearing",
      chapterNumber: 16,
      label: "Ending: Whistleblower",
      kind: "ending",
      stats: { sanity: 6, cynicism: 9, corporate: 1 },
      flags: ["exposed-heavig"],
      endingId: "whistleblower",
    });
    expect(tl.nodes).toHaveLength(2);
    expect(tl.unlockedEndings).toEqual(["whistleblower"]);
  });

  it("supports checking out an earlier node and forking two divergent children", () => {
    let tl = createEmptyTimeline();
    tl = recordTimelineNode(tl, {
      missionId: "ch-01-day-one",
      chapterNumber: 1,
      label: "Ch. 1: Day One",
      kind: "chapter",
      stats: BASE_STATS,
      flags: [],
    });
    const rootId = tl.headId as string;

    tl = recordTimelineNode(tl, {
      missionId: "ch-01-day-one",
      chapterNumber: 1,
      label: "Flattered Trevor",
      kind: "choice",
      stats: { sanity: 4, cynicism: 3, corporate: 6 },
      flags: ["flattered-trevor"],
    });
    const branchA = tl.headId;

    const checked = checkoutTimelineNode(tl, rootId);
    expect(checked).not.toBeNull();
    expect(checked?.timeline.headId).toBe(rootId);

    const forked = recordTimelineNode(checked?.timeline ?? tl, {
      missionId: "ch-01-day-one",
      chapterNumber: 1,
      label: "Roasted Trevor",
      kind: "choice",
      stats: { sanity: 6, cynicism: 9, corporate: 1 },
      flags: ["roasted-trevor"],
    });
    expect(forked.nodes).toHaveLength(3);
    const children = forked.nodes.filter((n) => n.parentId === rootId);
    expect(children).toHaveLength(2);
    expect(children.map((n) => n.id)).toContain(branchA);
    expect(children.map((n) => n.branch)).toEqual(["vp-track", "whistleblower"]);
  });

  it("computes layout with ghost nodes for undiscovered endings and validates runtime shape", () => {
    let tl = createEmptyTimeline();
    tl = recordTimelineNode(tl, {
      missionId: "ch-01-day-one",
      chapterNumber: 1,
      label: "Ch. 1: Day One",
      kind: "chapter",
      stats: BASE_STATS,
      flags: [],
    });
    const layout = computeStoryGraphLayout(tl);
    expect(layout.nodes.filter((n) => !n.isGhost)).toHaveLength(1);
    expect(layout.nodes.filter((n) => n.isGhost)).toHaveLength(4);
    expect(deriveRouteBranch({ sanity: 14, cynicism: 2, corporate: 2 }, ["brokered-peace"])).toBe(
      "clean-legend",
    );
    expect(isStoryTimelineState(tl)).toBe(true);
    expect(isStoryTimelineState({ nodes: "bad", headId: null, unlockedEndings: [] })).toBe(false);
    expect(checkoutTimelineNode(tl, "missing")).toBeNull();
  });
});
