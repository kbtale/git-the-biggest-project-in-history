<script lang="ts">
  import type { RepoState } from "../engine/types";
  import { computeDagLayout, type DagLayoutNode } from "../graph/dag-layout";

  interface Props {
    repo: RepoState;
    onOpenFull: () => void;
  }

  let { repo, onOpenFull }: Props = $props();

  interface MiniNode {
    hash: string;
    x: number;
    y: number;
    lane: number;
    isHead: boolean;
    label: string;
    color: string;
  }

  interface MiniEdge {
    id: string;
    path: string;
    color: string;
    isMerge: boolean;
  }

  const MAX_NODES = 6;
  const PHOSPHOR_LANES = ["#98cf84", "#7ec7cb", "#f2c672", "#e89a84"];

  function laneTone(lane: number): string {
    return PHOSPHOR_LANES[lane % PHOSPHOR_LANES.length] ?? "#98cf84";
  }

  function compactBadgeLabel(node: DagLayoutNode): string {
    const headBadge = node.badges.find((b) => b.kind === "head");
    if (headBadge) return headBadge.label.replace("HEAD -> ", "*");
    const branchBadge = node.badges.find((b) => b.kind === "branch");
    if (branchBadge) return branchBadge.label;
    const tagBadge = node.badges.find((b) => b.kind === "tag");
    if (tagBadge) return tagBadge.label;
    return "";
  }

  function getRowMetrics(rowCount: number): { topY: number; rowGap: number; height: number } {
    if (rowCount <= 1) return { topY: 22, rowGap: 0, height: 44 };
    const rowGap = rowCount === 2 ? 28 : 22;
    const topY = 20;
    return { topY, rowGap, height: topY + (rowCount - 1) * rowGap + 22 };
  }

  function createMiniEdge(
    parent: MiniNode,
    child: MiniNode,
    parentHash: string,
    isMerge: boolean,
  ): MiniEdge {
    const midX = (parent.x + child.x) / 2;
    const path =
      parent.y === child.y
        ? `M ${parent.x} ${parent.y} L ${child.x} ${child.y}`
        : `M ${parent.x} ${parent.y} C ${midX} ${parent.y}, ${midX} ${child.y}, ${child.x} ${child.y}`;
    return {
      id: `${parentHash}-${child.hash}`,
      path,
      color: isMerge ? child.color : parent.color,
      isMerge,
    };
  }

  function buildStripEdges(slice: DagLayoutNode[], nodeByHash: Map<string, MiniNode>): MiniEdge[] {
    const edges: MiniEdge[] = [];
    for (const raw of slice) {
      const child = nodeByHash.get(raw.hash);
      if (!child) continue;
      for (let i = 0; i < raw.parents.length; i += 1) {
        const parentHash = raw.parents[i];
        const parent = parentHash ? nodeByHash.get(parentHash) : undefined;
        if (parent && parentHash) edges.push(createMiniEdge(parent, child, parentHash, i > 0));
      }
    }
    return edges;
  }

  function buildStrip(state: RepoState) {
    const full = computeDagLayout(state, false);
    const ordered = [...full.nodes].sort((a, b) => a.x - b.x || a.y - b.y);
    const hasMore = ordered.length > MAX_NODES;
    const slice = hasMore ? ordered.slice(-MAX_NODES) : ordered;

    const lanes = Array.from(new Set(slice.map((n) => n.lane))).sort((a, b) => a - b);
    const laneRank = new Map(lanes.map((lane, idx) => [lane, idx]));
    const { topY, rowGap, height } = getRowMetrics(lanes.length);

    const startX = hasMore ? 44 : 36;
    const stepX = slice.length <= 1 ? 0 : Math.min(82, Math.floor(380 / (slice.length - 1)));
    const width = Math.max(240, startX + Math.max(0, slice.length - 1) * stepX + 48);

    const nodes: MiniNode[] = slice.map((node, idx) => {
      const rank = laneRank.get(node.lane) ?? 0;
      return {
        hash: node.hash,
        x: startX + idx * stepX,
        y: topY + rank * rowGap,
        lane: rank,
        isHead: node.isHead,
        label: compactBadgeLabel(node),
        color: laneTone(rank),
      };
    });

    const nodeByHash = new Map(nodes.map((n) => [n.hash, n]));
    return {
      nodes,
      edges: buildStripEdges(slice, nodeByHash),
      width,
      height,
      hasMore,
      totalCommits: ordered.length,
    };
  }

  const strip = $derived(buildStrip(repo));
</script>

<section
  class="dag-strip flex items-center gap-3 px-3 py-1.5 rounded border overflow-hidden shrink-0"
  aria-label="Live commit graph strip"
  data-mini-dag-strip
>
  <div class="flex flex-col shrink-0 leading-tight">
    <span class="font-mono text-[9px] uppercase tracking-[0.12em] font-bold dag-strip-kicker">
      DAG
    </span>
    <span class="font-mono text-[10px] dag-strip-count">
      {strip.totalCommits} {strip.totalCommits === 1 ? "commit" : "commits"}
    </span>
  </div>

  <div class="flex-1 min-w-0 overflow-hidden flex items-center">
    <svg
      viewBox="0 0 {strip.width} {strip.height}"
      preserveAspectRatio="xMinYMid meet"
      class="w-full max-h-[60px] block"
      role="img"
      aria-label="Recent commits diagram"
    >
      {#if strip.hasMore}
        <text
          x="10"
          y={Math.round(strip.height / 2) + 3}
          fill="#cbbca3"
          font-family="ui-monospace, monospace"
          font-size="11"
        >
          ...
        </text>
      {/if}

      {#each strip.edges as edge (edge.id)}
        <path
          d={edge.path}
          fill="none"
          stroke={edge.color}
          stroke-width={edge.isMerge ? "1.5" : "1.8"}
          stroke-dasharray={edge.isMerge ? "3 2" : undefined}
          stroke-linecap="round"
          opacity="0.9"
        />
      {/each}

      {#each strip.nodes as node (node.hash)}
        <g transform="translate({node.x}, {node.y})">
          {#if node.isHead}
            <circle
              r="7.5"
              fill="none"
              stroke="#f2c672"
              stroke-width="1.4"
              stroke-dasharray="2.5 2"
            />
          {/if}
          <circle
            r={node.isHead ? "4.6" : "3.6"}
            fill={node.isHead ? "#f2c672" : node.color}
            stroke="#1a1612"
            stroke-width="1.2"
          />
          <text
            x="0"
            y="14"
            text-anchor="middle"
            fill={node.isHead ? "#f7ecd7" : "#cbbca3"}
            font-family="ui-monospace, monospace"
            font-size="8.2"
            font-weight={node.isHead ? "700" : "500"}
          >
            {node.hash.slice(0, 6)}
          </text>
          {#if node.label}
            <text
              x="0"
              y="-10"
              text-anchor="middle"
              fill={node.isHead ? "#f2c672" : "#98cf84"}
              font-family="ui-monospace, monospace"
              font-size="7.6"
              font-weight="700"
            >
              {node.label.slice(0, 14)}
            </text>
          {/if}
        </g>
      {/each}
    </svg>
  </div>

  <button
    type="button"
    class="dag-strip-btn font-mono text-[10px] font-bold uppercase tracking-[0.08em] px-2.5 py-1 rounded shrink-0 cursor-pointer"
    onclick={onOpenFull}
  >
    Full Graph
  </button>
</section>
