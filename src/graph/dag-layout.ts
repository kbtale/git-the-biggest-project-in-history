import {
  getAllReferencedRoots,
  getHeadBranchName,
  getHeadCommitHash,
  getReachableCommits,
} from "../engine/repo-helpers";
import type { RepoState } from "../engine/types";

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
  const padX = 96;
  const padY = 86;

  const branchOrder = Object.keys(state.branches).sort((a, b) => {
    if (a === "main") return -1;
    if (b === "main") return 1;
    return a.localeCompare(b);
  });

  const commitLane = new Map<string, number>();
  let nextLane = 0;

  for (const branch of branchOrder) {
    const lane = nextLane;
    let curr: string | null = state.branches[branch] ?? null;
    let assignedAny = false;
    const seen = new Set<string>();
    while (curr && !seen.has(curr)) {
      seen.add(curr);
      if (!commitLane.has(curr)) {
        commitLane.set(curr, lane);
        assignedAny = true;
      } else {
        break;
      }
      curr = state.commits[curr]?.parents[0] ?? null;
    }
    if (assignedAny || branch === "main") {
      nextLane++;
    }
  }

  for (const remote of Object.values(state.remotes)) {
    for (const hash of Object.values(remote.tracking)) {
      if (!commitLane.has(hash)) {
        let curr: string | null = hash;
        const lane = nextLane++;
        const seen = new Set<string>();
        while (curr && !seen.has(curr)) {
          seen.add(curr);
          if (commitLane.has(curr)) break;
          commitLane.set(curr, lane);
          curr = state.commits[curr]?.parents[0] ?? null;
        }
      }
    }
  }

  const orphanLane = Math.max(nextLane, 1);
  for (const c of visibleCommits) {
    if (!commitLane.has(c.hash)) {
      commitLane.set(c.hash, reachable.has(c.hash) ? 0 : orphanLane);
    }
  }

  const badgeMap = new Map<string, RefBadge[]>();
  const addBadge = (hash: string, badge: RefBadge): void => {
    const list = badgeMap.get(hash) ?? [];
    list.push(badge);
    badgeMap.set(hash, list);
  };

  if (headHash && !headBranch) {
    addBadge(headHash, { label: "HEAD (detached)", kind: "head", active: true });
  }
  for (const name of branchOrder) {
    const tip = state.branches[name];
    if (tip) {
      addBadge(tip, {
        label: name === headBranch ? `HEAD -> ${name}` : name,
        kind: name === headBranch ? "head" : "branch",
        active: name === headBranch,
      });
    }
  }
  for (const remoteName of Object.keys(state.remotes).sort()) {
    const remote = state.remotes[remoteName];
    if (!remote) continue;
    for (const b of Object.keys(remote.tracking).sort()) {
      const tip = remote.tracking[b];
      if (tip) addBadge(tip, { label: `${remoteName}/${b}`, kind: "remote" });
    }
  }
  for (const tagName of Object.keys(state.tags).sort()) {
    const tag = state.tags[tagName];
    if (tag) addBadge(tag.target, { label: `tag:${tagName}`, kind: "tag" });
  }

  const depthMemo = new Map<string, number>();
  const getDepth = (hash: string, visiting = new Set<string>()): number => {
    const cached = depthMemo.get(hash);
    if (cached !== undefined) return cached;
    if (visiting.has(hash)) return 0;
    visiting.add(hash);
    const node = state.commits[hash];
    if (!node || node.parents.length === 0) {
      depthMemo.set(hash, 0);
      return 0;
    }
    let maxParentDepth = 0;
    for (const p of node.parents) {
      maxParentDepth = Math.max(maxParentDepth, getDepth(p, visiting) + 1);
    }
    depthMemo.set(hash, maxParentDepth);
    return maxParentDepth;
  };

  const occupiedCells = new Set<string>();
  const nodeByHash = new Map<string, DagLayoutNode>();
  const nodes: DagLayoutNode[] = visibleCommits.map((commit) => {
    const lane = commitLane.get(commit.hash) ?? 0;
    let col = getDepth(commit.hash);
    while (occupiedCells.has(`${col}:${lane}`)) {
      col += 1;
    }
    occupiedCells.add(`${col}:${lane}`);
    const x = padX + col * colGap;
    const y = padY + lane * laneGap;
    const orphaned = !reachable.has(commit.hash);

    let bisectRole: DagLayoutNode["bisectRole"] = "none";
    if (state.bisect?.active) {
      if (state.bisect.current === commit.hash) bisectRole = "current";
      else if (state.bisect.bad === commit.hash) bisectRole = "bad";
      else if (state.bisect.good.includes(commit.hash)) bisectRole = "good";
      else if (state.bisect.skipped.includes(commit.hash)) bisectRole = "skipped";
      else if (state.bisect.candidates.includes(commit.hash)) bisectRole = "suspect";
    }

    const node: DagLayoutNode = {
      hash: commit.hash,
      x,
      y,
      lane,
      color: orphaned ? "#64748b" : laneColor(lane),
      subject: commit.message.split("\n")[0] ?? "",
      author: commit.author,
      parents: [...commit.parents],
      orphaned,
      isHead: commit.hash === headHash,
      isDetachedHead: commit.hash === headHash && headBranch === null,
      badges: badgeMap.get(commit.hash) ?? [],
      bisectRole,
    };
    nodeByHash.set(commit.hash, node);
    return node;
  });

  const edges: DagLayoutEdge[] = [];
  for (const child of nodes) {
    child.parents.forEach((parentHash, parentIdx) => {
      const parent = nodeByHash.get(parentHash);
      if (!parent) return;
      const dx = Math.max(24, Math.abs(child.x - parent.x) * 0.45);
      const path =
        parent.y === child.y
          ? `M ${parent.x} ${parent.y} L ${child.x} ${child.y}`
          : `M ${parent.x} ${parent.y} C ${parent.x + dx} ${parent.y}, ${child.x - dx} ${child.y}, ${child.x} ${child.y}`;
      edges.push({
        id: `${parentHash}-${child.hash}`,
        fromHash: parentHash,
        toHash: child.hash,
        path,
        color: parentIdx > 0 ? child.color : parent.color,
        orphaned: child.orphaned || parent.orphaned,
        isMergeEdge: parentIdx > 0,
      });
    });
  }

  const maxX = nodes.reduce((acc, n) => Math.max(acc, n.x), 300);
  const maxY = nodes.reduce((acc, n) => Math.max(acc, n.y), 140);

  return {
    nodes,
    edges,
    width: maxX + 160,
    height: maxY + 110,
    compact,
    hasOrphans,
  };
}
