import { type EndingSummary, type PlayerStats, STORY_FLAGS, type StoryFlag } from "./types";

export const STORY_ROUTE_BRANCHES = ["main", "vp-track", "whistleblower", "clean-legend"] as const;
export type StoryRouteBranch = (typeof STORY_ROUTE_BRANCHES)[number];

export const STORY_TIMELINE_KINDS = ["chapter", "choice", "git-action", "ending"] as const;
export type StoryTimelineNodeKind = (typeof STORY_TIMELINE_KINDS)[number];

export const STORY_ENDING_IDS = [
  "vp-alignment",
  "whistleblower",
  "basement-ghost",
  "clean-legend",
] as const;
export type StoryEndingId = EndingSummary["id"];

export interface StoryTimelineNode {
  id: string;
  parentId: string | null;
  missionId: string;
  chapterNumber: number;
  label: string;
  kind: StoryTimelineNodeKind;
  branch: StoryRouteBranch;
  stats: PlayerStats;
  flags: StoryFlag[];
  endingId?: StoryEndingId;
}

export interface StoryTimelineState {
  nodes: StoryTimelineNode[];
  headId: string | null;
  unlockedEndings: StoryEndingId[];
}

export interface StoryTimelineInput {
  missionId: string;
  chapterNumber: number;
  label: string;
  kind: StoryTimelineNodeKind;
  stats: PlayerStats;
  flags: StoryFlag[];
  endingId?: StoryEndingId;
}

export interface PositionedStoryNode {
  id: string;
  x: number;
  y: number;
  lane: number;
  branch: StoryRouteBranch;
  color: string;
  isHead: boolean;
  isGhost: boolean;
  label: string;
  shortId: string;
  node?: StoryTimelineNode;
  endingId?: StoryEndingId;
}

export interface StoryGraphEdge {
  id: string;
  path: string;
  color: string;
  isGhost: boolean;
}

export interface StoryGraphLayout {
  nodes: PositionedStoryNode[];
  edges: StoryGraphEdge[];
  width: number;
  height: number;
}

const MAX_TIMELINE_NODES = 80;

const ROUTE_BRANCH_SET: ReadonlySet<string> = new Set(STORY_ROUTE_BRANCHES);
const TIMELINE_KIND_SET: ReadonlySet<string> = new Set(STORY_TIMELINE_KINDS);
const ENDING_ID_SET: ReadonlySet<string> = new Set(STORY_ENDING_IDS);
const FLAG_SET: ReadonlySet<string> = new Set(STORY_FLAGS);

function isFlagValue(value: unknown): value is StoryFlag {
  return typeof value === "string" && FLAG_SET.has(value);
}

export const ROUTE_BRANCH_COLORS: Record<StoryRouteBranch, string> = {
  main: "#98cf84",
  "vp-track": "#f2c672",
  whistleblower: "#e89a84",
  "clean-legend": "#8ed1d6",
};

const ROUTE_BRANCH_LANES: Record<StoryRouteBranch, number> = {
  main: 0,
  "vp-track": 1,
  whistleblower: 2,
  "clean-legend": 3,
};

const ENDING_META: Record<StoryEndingId, { label: string; branch: StoryRouteBranch }> = {
  "basement-ghost": { label: "Locked: Quiet Keeper", branch: "main" },
  "vp-alignment": { label: "Locked: VP Track", branch: "vp-track" },
  whistleblower: { label: "Locked: Whistleblower", branch: "whistleblower" },
  "clean-legend": { label: "Locked: Clean Legend", branch: "clean-legend" },
};

export function createEmptyTimeline(): StoryTimelineState {
  return { nodes: [], headId: null, unlockedEndings: [] };
}

export function deriveRouteBranch(
  stats: PlayerStats,
  flags: readonly StoryFlag[],
): StoryRouteBranch {
  if (flags.includes("exposed-heavig")) return "whistleblower";
  if (flags.includes("negotiated-equity") || stats.corporate >= stats.cynicism + 2) {
    return "vp-track";
  }
  if (stats.cynicism >= stats.sanity + 2) return "whistleblower";
  if (stats.sanity >= 14 && flags.includes("brokered-peace")) return "clean-legend";
  return "main";
}

function makeNodeId(timeline: StoryTimelineState, input: StoryTimelineInput): string {
  const seed = `${timeline.headId ?? "root"}:${input.missionId}:${input.kind}:${input.label}:${timeline.nodes.length + 1}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const suffix = (h >>> 0).toString(16).padStart(8, "0").slice(0, 6);
  return `s${suffix}`;
}

function uniqueEndingList(
  existing: readonly StoryEndingId[],
  endingId: StoryEndingId | undefined,
): StoryEndingId[] {
  if (!endingId || existing.includes(endingId)) return [...existing];
  return [...existing, endingId];
}

function trimTimelineNodes(nodes: StoryTimelineNode[]): StoryTimelineNode[] {
  if (nodes.length <= MAX_TIMELINE_NODES) return nodes;
  return nodes.slice(nodes.length - MAX_TIMELINE_NODES);
}

export function recordTimelineNode(
  timeline: StoryTimelineState,
  input: StoryTimelineInput,
): StoryTimelineState {
  const branch = deriveRouteBranch(input.stats, input.flags);
  const head = timeline.headId ? timeline.nodes.find((n) => n.id === timeline.headId) : undefined;
  if (
    head &&
    head.missionId === input.missionId &&
    head.kind === input.kind &&
    head.label === input.label
  ) {
    const updated: StoryTimelineNode = {
      ...head,
      branch,
      stats: { ...input.stats },
      flags: [...input.flags],
      ...(input.endingId ? { endingId: input.endingId } : {}),
    };
    return {
      nodes: timeline.nodes.map((n) => (n.id === head.id ? updated : n)),
      headId: head.id,
      unlockedEndings: uniqueEndingList(timeline.unlockedEndings, input.endingId),
    };
  }

  let id = makeNodeId(timeline, input);
  let salt = 1;
  while (timeline.nodes.some((n) => n.id === id)) {
    id = `${makeNodeId(timeline, input)}${salt}`;
    salt += 1;
  }

  const nextNode: StoryTimelineNode = {
    id,
    parentId: timeline.headId,
    missionId: input.missionId,
    chapterNumber: input.chapterNumber,
    label: input.label,
    kind: input.kind,
    branch,
    stats: { ...input.stats },
    flags: [...input.flags],
    ...(input.endingId ? { endingId: input.endingId } : {}),
  };

  return {
    nodes: trimTimelineNodes([...timeline.nodes, nextNode]),
    headId: id,
    unlockedEndings: uniqueEndingList(timeline.unlockedEndings, input.endingId),
  };
}

export function checkoutTimelineNode(
  timeline: StoryTimelineState,
  nodeId: string,
): { timeline: StoryTimelineState; node: StoryTimelineNode } | null {
  const node = timeline.nodes.find((n) => n.id === nodeId);
  if (!node) return null;
  return {
    timeline: { ...timeline, headId: node.id },
    node,
  };
}

function buildDepthLookup(nodes: readonly StoryTimelineNode[]): Map<string, number> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const memo = new Map<string, number>();

  const depthOf = (id: string, seen: Set<string>): number => {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    if (seen.has(id)) return 0;
    seen.add(id);
    const node = byId.get(id);
    if (!node?.parentId || !byId.has(node.parentId)) {
      memo.set(id, 0);
      return 0;
    }
    const depth = depthOf(node.parentId, seen) + 1;
    memo.set(id, depth);
    return depth;
  };

  for (const node of nodes) {
    depthOf(node.id, new Set());
  }
  return memo;
}

function createCurvePath(parent: PositionedStoryNode, child: PositionedStoryNode): string {
  const midX = Math.round((parent.x + child.x) / 2);
  if (parent.y === child.y) return `M ${parent.x} ${parent.y} L ${child.x} ${child.y}`;
  return `M ${parent.x} ${parent.y} C ${midX} ${parent.y}, ${midX} ${child.y}, ${child.x} ${child.y}`;
}

function appendGhostEndings(
  timeline: StoryTimelineState,
  positioned: PositionedStoryNode[],
  edges: StoryGraphEdge[],
  ghostX: number,
  padY: number,
  laneGap: number,
): void {
  for (const endingId of STORY_ENDING_IDS) {
    if (timeline.unlockedEndings.includes(endingId)) continue;
    const meta = ENDING_META[endingId];
    const lane = ROUTE_BRANCH_LANES[meta.branch];
    const ghost: PositionedStoryNode = {
      id: `ghost-${endingId}`,
      x: ghostX,
      y: padY + lane * laneGap,
      lane,
      branch: meta.branch,
      color: ROUTE_BRANCH_COLORS[meta.branch],
      isHead: false,
      isGhost: true,
      label: meta.label,
      shortId: "locked",
      endingId,
    };
    positioned.push(ghost);
    const anchor = [...positioned].reverse().find((n) => !n.isGhost && n.branch === meta.branch);
    if (anchor) {
      edges.push({
        id: `${anchor.id}-${ghost.id}`,
        path: createCurvePath(anchor, ghost),
        color: ghost.color,
        isGhost: true,
      });
    }
  }
}

export function computeStoryGraphLayout(timeline: StoryTimelineState): StoryGraphLayout {
  const colGap = 112;
  const laneGap = 72;
  const padX = 76;
  const padY = 58;
  const depthMap = buildDepthLookup(timeline.nodes);
  const occupied = new Set<string>();
  const positioned: PositionedStoryNode[] = [];
  let maxCol = 0;

  for (const node of timeline.nodes) {
    const lane = ROUTE_BRANCH_LANES[node.branch];
    let col = depthMap.get(node.id) ?? 0;
    while (occupied.has(`${col}:${lane}`)) col += 1;
    occupied.add(`${col}:${lane}`);
    maxCol = Math.max(maxCol, col);
    positioned.push({
      id: node.id,
      x: padX + col * colGap,
      y: padY + lane * laneGap,
      lane,
      branch: node.branch,
      color: ROUTE_BRANCH_COLORS[node.branch],
      isHead: node.id === timeline.headId,
      isGhost: false,
      label: node.label,
      shortId: node.id.slice(0, 6),
      node,
      ...(node.endingId ? { endingId: node.endingId } : {}),
    });
  }

  const byId = new Map(positioned.map((n) => [n.id, n]));
  const edges: StoryGraphEdge[] = [];
  for (const node of timeline.nodes) {
    if (!node.parentId) continue;
    const parent = byId.get(node.parentId);
    const child = byId.get(node.id);
    if (parent && child) {
      edges.push({
        id: `${parent.id}-${child.id}`,
        path: createCurvePath(parent, child),
        color: child.color,
        isGhost: false,
      });
    }
  }

  const ghostCol = timeline.nodes.length === 0 ? 1 : maxCol + 1;
  const ghostX = padX + ghostCol * colGap;
  appendGhostEndings(timeline, positioned, edges, ghostX, padY, laneGap);

  return {
    nodes: positioned,
    edges,
    width: Math.max(460, ghostX + 104),
    height: padY * 2 + 3 * laneGap + 18,
  };
}

function isBoundedStat(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 99;
}

function isValidStats(value: unknown): value is PlayerStats {
  if (typeof value !== "object" || value === null) return false;
  const obj = value as Record<string, unknown>;
  return isBoundedStat(obj.sanity) && isBoundedStat(obj.cynicism) && isBoundedStat(obj.corporate);
}

function isValidEndingId(value: unknown): value is StoryEndingId {
  return typeof value === "string" && ENDING_ID_SET.has(value);
}

function hasValidNodeIdentity(obj: Record<string, unknown>): boolean {
  const validId = typeof obj.id === "string" && obj.id.length > 0;
  const validParent = obj.parentId === null || typeof obj.parentId === "string";
  const validMeta = typeof obj.missionId === "string" && typeof obj.label === "string";
  const validChapter = typeof obj.chapterNumber === "number" && Number.isInteger(obj.chapterNumber);
  return validId && validParent && validMeta && validChapter;
}

function isTimelineNode(value: unknown): value is StoryTimelineNode {
  if (typeof value !== "object" || value === null) return false;
  const obj = value as Record<string, unknown>;
  if (!hasValidNodeIdentity(obj)) return false;
  const validKind = typeof obj.kind === "string" && TIMELINE_KIND_SET.has(obj.kind);
  const validBranch = typeof obj.branch === "string" && ROUTE_BRANCH_SET.has(obj.branch);
  const validFlags = Array.isArray(obj.flags) && obj.flags.every(isFlagValue);
  const validEnding = obj.endingId === undefined || isValidEndingId(obj.endingId);
  return validKind && validBranch && isValidStats(obj.stats) && validFlags && validEnding;
}

export function isStoryTimelineState(value: unknown): value is StoryTimelineState {
  if (typeof value !== "object" || value === null) return false;
  const obj = value as Record<string, unknown>;
  if (!Array.isArray(obj.nodes) || !obj.nodes.every(isTimelineNode)) return false;
  if (obj.headId !== null && typeof obj.headId !== "string") return false;
  if (!Array.isArray(obj.unlockedEndings) || !obj.unlockedEndings.every(isValidEndingId)) {
    return false;
  }
  return true;
}
