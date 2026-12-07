import {
  getAllReferencedRoots,
  getHeadBranchName,
  getHeadCommitHash,
  getReachableCommits,
} from "../engine/repo-helpers";
import type { CommitNode, RepoState } from "../engine/types";

export interface RefBadge {
  label: string;
  kind: "head" | "branch" | "remote" | "tag";
  active?: boolean;
}

export interface DagLayoutNode {
  hash: string;
  x: number;
  y: number;
  lane: number;
  color: string;
  subject: string;
  author: string;
  parents: string[];
  orphaned: boolean;
  isHead: boolean;
  isDetachedHead: boolean;
  badges: RefBadge[];
  bisectRole: "none" | "good" | "bad" | "suspect" | "current" | "skipped";
}

export interface DagLayoutEdge {
  id: string;
  fromHash: string;
  toHash: string;
  path: string;
  color: string;
  orphaned: boolean;
  isMergeEdge: boolean;
}

export interface DagLayout {
  nodes: DagLayoutNode[];
  edges: DagLayoutEdge[];
  width: number;
  height: number;
  compact: boolean;
  hasOrphans: boolean;
}

const LANE_COLORS = ["#34d399", "#38bdf8", "#fbbf24", "#fb7185", "#a78bfa", "#2dd4bf", "#f97316"];

function laneColor(lane: number): string {
  return LANE_COLORS[lane % LANE_COLORS.length] ?? "#34d399";
}

function paintLaneChain(
  state: RepoState,
  startHash: string | null,
  lane: number,
  commitLane: Map<string, number>,
): boolean {
  let curr = startHash;
  let assignedAny = false;
  const seen = new Set<string>();
  while (curr && !seen.has(curr) && !commitLane.has(curr)) {
    seen.add(curr);
    commitLane.set(curr, lane);
    assignedAny = true;
    curr = state.commits[curr]?.parents[0] ?? null;
  }
  return assignedAny;
}

function assignRemoteLanes(
  state: RepoState,
  commitLane: Map<string, number>,
  startLane: number,
): number {
  let nextLane = startLane;
  for (const remote of Object.values(state.remotes)) {
    for (const hash of Object.values(remote.tracking)) {
      if (paintLaneChain(state, hash, nextLane, commitLane)) nextLane++;
    }
  }
  return nextLane;
}

function assignCommitLanes(
  state: RepoState,
  branchOrder: string[],
  visibleCommits: CommitNode[],
  reachable: Set<string>,
): Map<string, number> {
  const commitLane = new Map<string, number>();
  let nextLane = 0;
  for (const branch of branchOrder) {
    const painted = paintLaneChain(state, state.branches[branch] ?? null, nextLane, commitLane);
    if (painted || branch === "main") nextLane++;
  }
  nextLane = assignRemoteLanes(state, commitLane, nextLane);
  const orphanLane = Math.max(nextLane, 1);
  for (const c of visibleCommits) {
    if (!commitLane.has(c.hash)) commitLane.set(c.hash, reachable.has(c.hash) ? 0 : orphanLane);
  }
  return commitLane;
}

function addRemoteBadges(state: RepoState, add: (hash: string, badge: RefBadge) => void): void {
  for (const remoteName of Object.keys(state.remotes).sort()) {
    const tracking = state.remotes[remoteName]?.tracking ?? {};
    for (const b of Object.keys(tracking).sort()) {
      const tip = tracking[b];
      if (tip) add(tip, { label: `${remoteName}/${b}`, kind: "remote" });
    }
  }
}

function collectRefBadges(
  state: RepoState,
  branchOrder: string[],
  headHash: string | null,
  headBranch: string | null,
): Map<string, RefBadge[]> {
  const badgeMap = new Map<string, RefBadge[]>();
  const add = (hash: string, badge: RefBadge) => {
    const list = badgeMap.get(hash) ?? [];
    list.push(badge);
    badgeMap.set(hash, list);
  };
  if (headHash && !headBranch) {
    add(headHash, { label: "HEAD (detached)", kind: "head", active: true });
  }
  for (const name of branchOrder) {
    const tip = state.branches[name];
    if (!tip) continue;
    const isHead = name === headBranch;
    add(tip, {
      label: isHead ? `HEAD -> ${name}` : name,
      kind: isHead ? "head" : "branch",
      active: isHead,
    });
  }
  addRemoteBadges(state, add);
  for (const tagName of Object.keys(state.tags).sort()) {
    const tag = state.tags[tagName];
    if (tag) add(tag.target, { label: `tag:${tagName}`, kind: "tag" });
  }
  return badgeMap;
}

function getBisectRole(state: RepoState, hash: string): DagLayoutNode["bisectRole"] {
  const b = state.bisect;
  if (!b?.active) return "none";
  if (b.current === hash) return "current";
  if (b.bad === hash) return "bad";
  if (b.good.includes(hash)) return "good";
  if (b.skipped.includes(hash)) return "skipped";
  if (b.candidates.includes(hash)) return "suspect";
  return "none";
}

function buildDepthLookup(state: RepoState): (hash: string) => number {
  const memo = new Map<string, number>();
  const getDepth = (hash: string, visiting = new Set<string>()): number => {
    const cached = memo.get(hash);
    if (cached !== undefined) return cached;
    if (visiting.has(hash)) return 0;
    visiting.add(hash);
    const node = state.commits[hash];
    if (!node || node.parents.length === 0) {
      memo.set(hash, 0);
      return 0;
    }
    let maxParent = 0;
    for (const p of node.parents) maxParent = Math.max(maxParent, getDepth(p, visiting) + 1);
    memo.set(hash, maxParent);
    return maxParent;
  };
  return (hash) => getDepth(hash);
}

function createDagEdge(
  parent: DagLayoutNode,
  child: DagLayoutNode,
  parentHash: string,
  parentIdx: number,
): DagLayoutEdge {
  const dx = Math.max(24, Math.abs(child.x - parent.x) * 0.45);
  const path =
    parent.y === child.y
      ? `M ${parent.x} ${parent.y} L ${child.x} ${child.y}`
      : `M ${parent.x} ${parent.y} C ${parent.x + dx} ${parent.y}, ${child.x - dx} ${child.y}, ${child.x} ${child.y}`;
  return {
    id: `${parentHash}-${child.hash}`,
    fromHash: parentHash,
    toHash: child.hash,
    path,
    color: parentIdx > 0 ? child.color : parent.color,
    orphaned: child.orphaned || parent.orphaned,
    isMergeEdge: parentIdx > 0,
  };
}

function buildEdges(
  nodes: DagLayoutNode[],
  nodeByHash: Map<string, DagLayoutNode>,
): DagLayoutEdge[] {
  const edges: DagLayoutEdge[] = [];
  for (const child of nodes) {
    for (let parentIdx = 0; parentIdx < child.parents.length; parentIdx++) {
      const parentHash = child.parents[parentIdx];
      const parent = parentHash ? nodeByHash.get(parentHash) : undefined;
      if (parent && parentHash) edges.push(createDagEdge(parent, child, parentHash, parentIdx));
    }
  }
  return edges;
}

export function computeDagLayout(state: RepoState, includeOrphans: boolean): DagLayout {
  const reachable = getReachableCommits(state, getAllReferencedRoots(state));
  const headHash = getHeadCommitHash(state);
  const headBranch = getHeadBranchName(state);

  const allCommits = Object.values(state.commits).sort((a, b) => a.timestamp - b.timestamp);
  const hasOrphans = allCommits.some((c) => !reachable.has(c.hash));
  const visibleCommits = allCommits.filter((c) => includeOrphans || reachable.has(c.hash));
  const compact = visibleCommits.length > 14;
  const colGap = compact ? 58 : 136;
  const laneGap = compact ? 64 : 86;

  const branchOrder = Object.keys(state.branches).sort((a, b) => {
    if (a === "main") return -1;
    if (b === "main") return 1;
    return a.localeCompare(b);
  });
  const commitLane = assignCommitLanes(state, branchOrder, visibleCommits, reachable);
  const badgeMap = collectRefBadges(state, branchOrder, headHash, headBranch);
  const getDepth = buildDepthLookup(state);

  const occupied = new Set<string>();
  const nodeByHash = new Map<string, DagLayoutNode>();
  const nodes: DagLayoutNode[] = visibleCommits.map((commit) => {
    const lane = commitLane.get(commit.hash) ?? 0;
    let col = getDepth(commit.hash);
    while (occupied.has(`${col}:${lane}`)) col += 1;
    occupied.add(`${col}:${lane}`);
    const orphaned = !reachable.has(commit.hash);
    const node: DagLayoutNode = {
      hash: commit.hash,
      x: 96 + col * colGap,
      y: 86 + lane * laneGap,
      lane,
      color: orphaned ? "#64748b" : laneColor(lane),
      subject: commit.message.split("\n")[0] ?? "",
      author: commit.author,
      parents: [...commit.parents],
      orphaned,
      isHead: commit.hash === headHash,
      isDetachedHead: commit.hash === headHash && headBranch === null,
      badges: badgeMap.get(commit.hash) ?? [],
      bisectRole: getBisectRole(state, commit.hash),
    };
    nodeByHash.set(commit.hash, node);
    return node;
  });

  const maxX = nodes.reduce((acc, n) => Math.max(acc, n.x), 300);
  const maxY = nodes.reduce((acc, n) => Math.max(acc, n.y), 140);
  return {
    nodes,
    edges: buildEdges(nodes, nodeByHash),
    width: maxX + 160,
    height: maxY + 110,
    compact,
    hasOrphans,
  };
}
