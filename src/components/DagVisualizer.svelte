<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import { hasConflicts } from "../engine/repo-helpers";
  import type { RepoState } from "../engine/types";
  import { computeDagLayout, type DagLayoutNode } from "../graph/dag-layout";

  interface Props {
    repo: RepoState;
    onOpenConflicts?: () => void;
  }

  let { repo, onOpenConflicts }: Props = $props();

  let showOrphans = $state(true);
  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let dragging = $state(false);
  let dragOriginX = $state(0);
  let dragOriginY = $state(0);
  let selectedHash = $state<string | null>(null);

  const layout = $derived(computeDagLayout(repo, showOrphans));
  const conflicted = $derived(hasConflicts(repo));
  const selectedCommit = $derived(selectedHash ? (repo.commits[selectedHash] ?? null) : null);

  function resetView() {
    zoom = 1;
    panX = 0;
    panY = 0;
  }

  function adjustZoom(delta: number) {
    zoom = Math.max(0.45, Math.min(1.8, Number((zoom + delta).toFixed(2))));
  }

  function handlePointerDown(event: PointerEvent) {
    if ((event.target as HTMLElement).closest("[data-commit-node]")) return;
    dragging = true;
    dragOriginX = event.clientX - panX;
    dragOriginY = event.clientY - panY;
  }

  function handlePointerMove(event: PointerEvent) {
    if (!dragging) return;
    panX = event.clientX - dragOriginX;
    panY = event.clientY - dragOriginY;
  }

  function handlePointerUp() {
    dragging = false;
  }

  function nodeStrokeColor(node: DagLayoutNode): string {
    if (node.bisectRole === "current") return "var(--accent-amber)";
    if (node.bisectRole === "bad") return "var(--accent-danger)";
    if (node.bisectRole === "good") return "var(--accent-signal)";
    if (node.isHead) return "var(--text-primary)";
    return node.color;
  }

  function edgeDash(edge: { orphaned: boolean; isMergeEdge: boolean }): string | undefined {
    if (edge.orphaned) return "5 4";
    if (edge.isMergeEdge) return "6 3";
    return undefined;
  }

  function badgeColor(kind: "head" | "branch" | "remote" | "tag"): { bg: string; fg: string; border: string } {
    if (kind === "head") {
      return { bg: "var(--accent-amber)", fg: "#0d1016", border: "var(--accent-amber)" };
    }
    if (kind === "remote") {
      return { bg: "var(--surface-elevated)", fg: "var(--accent-violet)", border: "var(--accent-violet)" };
    }
    if (kind === "tag") {
      return { bg: "var(--surface-elevated)", fg: "var(--accent-cyan)", border: "var(--accent-cyan)" };
    }
    return { bg: "var(--surface-elevated)", fg: "var(--accent-signal)", border: "var(--accent-signal)" };
  }
</script>

<section
  class="flex flex-col h-full min-h-0 rounded-lg border overflow-hidden"
  style="background: var(--surface-panel); border-color: var(--border-hairline);"
  aria-label="Live Commit Graph"
>
  <div
    class="px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-b text-xs"
    style="border-color: var(--border-hairline); background: var(--surface-elevated);"
  >
    <div class="flex items-center gap-2">
      <span class="font-mono font-semibold uppercase tracking-wider" style="color: var(--text-primary);">
        Commit DAG
      </span>
      <span class="font-mono px-1.5 py-0.5 rounded text-[11px]" style="background: var(--surface-panel); color: var(--text-muted);">
        {layout.nodes.length} commits
      </span>
      {#if repo.bisect?.active}
        <span
          class="font-mono px-2 py-0.5 rounded text-[11px] font-semibold"
          style="background: var(--accent-amber); color: #0d1016;"
        >
          BISECT: {repo.bisect.candidates.length} suspects left
        </span>
      {/if}
      {#if conflicted}
        <Button
          class="tactile-btn font-mono px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer"
          style="background: var(--accent-danger); color: #ffffff;"
          onclick={() => onOpenConflicts?.()}
        >
          CONFLICT ACTIVE - Resolve
        </Button>
      {/if}
    </div>

    <div class="flex items-center gap-1.5 font-mono">
      {#if layout.hasOrphans}
        <Button
          class="tactile-btn px-2 py-1 rounded border text-[11px] cursor-pointer"
          style="border-color: var(--border-strong); background: {showOrphans ? 'var(--surface-panel)' : 'transparent'}; color: var(--text-secondary);"
          onclick={() => (showOrphans = !showOrphans)}
        >
          {showOrphans ? "Hide Ghosts" : "Show Ghosts"}
        </Button>
      {/if}
      <Button
        aria-label="Zoom out graph"
        class="tactile-btn px-2 py-1 rounded border text-[11px] cursor-pointer"
        style="border-color: var(--border-hairline); color: var(--text-secondary);"
        onclick={() => adjustZoom(-0.15)}
      >
        -
      </Button>
      <Button
        aria-label="Reset graph view"
        class="tactile-btn px-2 py-1 rounded border text-[11px] cursor-pointer"
        style="border-color: var(--border-hairline); color: var(--text-secondary);"
        onclick={resetView}
      >
        {Math.round(zoom * 100)}%
      </Button>
      <Button
        aria-label="Zoom in graph"
        class="tactile-btn px-2 py-1 rounded border text-[11px] cursor-pointer"
        style="border-color: var(--border-hairline); color: var(--text-secondary);"
        onclick={() => adjustZoom(0.15)}
      >
        +
      </Button>
    </div>
  </div>

  <section
    class="relative flex-1 min-h-0 overflow-auto select-none"
    style="background: var(--surface-desk); cursor: {dragging ? 'grabbing' : 'grab'};"
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointerleave={handlePointerUp}
    aria-label="Interactive commit graph viewport"
  >
    <svg
      width={Math.max(layout.width * zoom, 640)}
      height={Math.max(layout.height * zoom, 220)}
      class="block"
    >
      <title>Git Commit Graph DAG</title>
      <g transform="translate({panX}, {panY}) scale({zoom})">
        {#each layout.edges as edge (edge.id)}
          <path
            d={edge.path}
            fill="none"
            stroke={edge.color}
            stroke-width={edge.isMergeEdge ? 2 : 2.5}
            stroke-dasharray={edgeDash(edge)}
            opacity={edge.orphaned ? 0.35 : 0.85}
            class="dag-edge-enter"
          />
        {/each}

        {#each layout.nodes as node (node.hash)}
          <g transform="translate({node.x}, {node.y})" data-commit-node={node.hash}>
            <g class="dag-node-enter">
              <a
                href={`#commit-${node.hash}`}
                class="cursor-pointer outline-none"
                aria-label="Commit {node.hash}: {node.subject}"
                onclick={(e) => {
                  e.preventDefault();
                  selectedHash = selectedHash === node.hash ? null : node.hash;
                }}
              >
            {#if node.bisectRole === "suspect" || node.bisectRole === "current"}
              <circle
                r={layout.compact ? 14 : 19}
                fill="none"
                stroke={node.bisectRole === "current" ? "var(--accent-amber)" : "var(--accent-cyan)"}
                stroke-width="2"
                stroke-dasharray="4 3"
              />
            {/if}

            {#if node.isHead}
              <circle
                r={layout.compact ? 12 : 16}
                fill="none"
                stroke="var(--accent-amber)"
                stroke-width="2"
                opacity="0.85"
              />
            {/if}

            <circle
              r={layout.compact ? 8 : 11}
              fill={node.orphaned ? "var(--surface-panel)" : node.color}
              stroke={nodeStrokeColor(node)}
              stroke-width={selectedHash === node.hash ? 3 : 2}
              stroke-dasharray={node.orphaned ? "3 2" : undefined}
              opacity={node.orphaned ? 0.55 : 1}
            />

            {#if !layout.compact || node.badges.length > 0 || node.isHead || node.bisectRole !== "none"}
              <text
                y={layout.compact ? 22 : 27}
                text-anchor="middle"
                fill="var(--text-secondary)"
                font-size={layout.compact ? "9" : "10"}
                font-family="var(--font-mono)"
              >
                {node.hash}
              </text>
            {/if}

            {#if !layout.compact}
              <text
                y="40"
                text-anchor="middle"
                fill="var(--text-muted)"
                font-size="9.5"
              >
                {node.subject.length > 18 ? `${node.subject.slice(0, 17)}...` : node.subject}
              </text>
            {/if}

            {#each node.badges as badge, bIdx (`${node.hash}-${badge.label}`)}
              {const palette = $derived(badgeColor(badge.kind))}
              <g transform="translate(0, {-26 - bIdx * 19})">
                <rect
                  x={-(badge.label.length * 3.5 + 8)}
                  y="-11"
                  width={badge.label.length * 7 + 16}
                  height="16"
                  rx="4"
                  fill={palette.bg}
                  stroke={palette.border}
                  stroke-width="1"
                />
                <text
                  y="0"
                  text-anchor="middle"
                  fill={palette.fg}
                  font-size="9.5"
                  font-weight="600"
                  font-family="var(--font-mono)"
                >
                  {badge.label}
                </text>
              </g>
            {/each}
              </a>
            </g>
          </g>
        {/each}
      </g>
    </svg>
  </section>

  {#if selectedCommit}
    <div
      class="px-3 py-2 border-t text-xs font-mono flex flex-wrap items-center justify-between gap-2"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div class="space-y-0.5 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-semibold" style="color: var(--accent-amber);">{selectedCommit.hash}</span>
          <span style="color: var(--text-primary);">{selectedCommit.message.split("\n")[0]}</span>
          <span style="color: var(--text-muted);">by {selectedCommit.author}</span>
        </div>
        <div style="color: var(--text-muted);">
          Parents: {selectedCommit.parents.length > 0 ? selectedCommit.parents.join(", ") : "(root)"} |
          Files: {Object.keys(selectedCommit.tree).sort().join(", ")}
        </div>
      </div>
      <Button
        class="tactile-btn px-2 py-0.5 rounded border text-[11px] cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-secondary);"
        onclick={() => (selectedHash = null)}
      >
        Dismiss
      </Button>
    </div>
  {/if}
</section>
