<script lang="ts">
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import {
    computeStoryGraphLayout,
    type PositionedStoryNode,
    ROUTE_BRANCH_COLORS,
    STORY_ROUTE_BRANCHES,
    type StoryRouteBranch,
    type StoryTimelineState,
  } from "../../vn/story-timeline";

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    timeline: StoryTimelineState;
    onCheckout: (nodeId: string) => void;
  }

  let { open, onOpenChange, timeline, onCheckout }: Props = $props();

  const BRANCH_LABELS: Record<StoryRouteBranch, string> = {
    main: "main",
    "vp-track": "vp-track",
    whistleblower: "whistleblower",
    "clean-legend": "clean-legend",
  };

  const layout = $derived(computeStoryGraphLayout(timeline));
  const visitedNodes = $derived(layout.nodes.filter((n) => !n.isGhost));
  let selectedId = $state<string | null>(null);

  $effect(() => {
    if (!open) return;
    const headExists = timeline.headId && timeline.nodes.some((n) => n.id === timeline.headId);
    if (headExists) {
      selectedId = timeline.headId;
    } else {
      selectedId = visitedNodes[visitedNodes.length - 1]?.id ?? null;
    }
  });

  const selectedNode = $derived(
    selectedId ? (timeline.nodes.find((n) => n.id === selectedId) ?? null) : null,
  );

  function selectPositioned(p: PositionedStoryNode): void {
    if (p.isGhost || !p.node) return;
    selectedId = p.node.id;
  }

  function nodeRingShadow(p: PositionedStoryNode, isSelected: boolean): string {
    if (isSelected) return "0 0 0 3px #f5ead4";
    if (p.isHead) return "0 0 0 2px #f2c672";
    return "0 0 0 1px #1d1a16";
  }

  function handleCheckout(): void {
    if (!selectedNode) return;
    onCheckout(selectedNode.id);
  }
</script>

<Dialog {open} {onOpenChange}>
  <DialogBackdrop class="fixed inset-0 bg-[#1e140d]/68 z-50" />
  <DialogContent
    class="paper-panel fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(95vw,940px)] max-h-[88vh] flex flex-col overflow-hidden"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
      style="background: rgb(61 44 34 / 0.06); border-color: var(--border-hairline);"
    >
      <div class="min-w-0">
        <DialogTitle class="text-sm sm:text-base font-bold m-0">
          Story Timeline
        </DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--ink-soft);">
          {timeline.unlockedEndings.length} / 4 Endings Discovered. Pick any past node to check out that branch and fork from there.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close story timeline" class="paper-btn px-2.5 py-1 text-xs shrink-0">
        Esc
      </DialogClose>
    </div>

    <div
      class="px-4 py-2 border-b flex flex-wrap items-center gap-3 text-[11px] font-mono shrink-0"
      style="border-color: var(--border-hairline);"
    >
      {#each STORY_ROUTE_BRANCHES as branch (branch)}
        <span class="inline-flex items-center gap-1.5" style="color: var(--ink-soft);">
          <span
            class="inline-block w-2.5 h-2.5 rounded-full border border-[#1d1a16]/60"
            style="background: {ROUTE_BRANCH_COLORS[branch]};"
          ></span>
          {BRANCH_LABELS[branch]}
        </span>
      {/each}
    </div>

    <div class="p-3 flex-1 min-h-0 overflow-hidden flex flex-col gap-3">
      <div
        class="crt-bezel relative flex-1 min-h-[260px] rounded-lg border overflow-auto"
        data-story-timeline-graph
      >
        <div
          class="relative"
          style="width: {layout.width}px; height: {layout.height}px;"
        >
          <svg
            width={layout.width}
            height={layout.height}
            viewBox="0 0 {layout.width} {layout.height}"
            class="absolute inset-0 pointer-events-none"
            aria-hidden="true"
          >
            {#each layout.edges as edge (edge.id)}
              <path
                d={edge.path}
                fill="none"
                stroke={edge.color}
                stroke-width={edge.isGhost ? "1.5" : "2.25"}
                stroke-dasharray={edge.isGhost ? "5 4" : undefined}
                stroke-linecap="round"
                opacity={edge.isGhost ? "0.42" : "0.9"}
              />
            {/each}
          </svg>

          {#each layout.nodes as p (p.id)}
            {#if p.isGhost}
              <div
                class="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 pointer-events-none opacity-70"
                style="left: {p.x}px; top: {p.y}px;"
              >
                <span
                  class="w-6 h-6 rounded-full border-2 border-dashed flex items-center justify-center font-mono text-[9px]"
                  style="border-color: {p.color}; color: {p.color}; background: #1d1a16;"
                >
                  ?
                </span>
                <span
                  class="font-mono text-[9px] whitespace-nowrap px-1.5 py-0.5 rounded"
                  style="background: #27221d; color: #c7b79e;"
                >
                  {p.label}
                </span>
              </div>
            {:else}
              <button
                type="button"
                class="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 bg-transparent border-0 p-1 cursor-pointer group"
                style="left: {p.x}px; top: {p.y}px;"
                aria-label="Select timeline node {p.label}"
                aria-pressed={selectedId === p.id}
                onclick={() => selectPositioned(p)}
              >
                <span
                  class="w-7 h-7 rounded-full flex items-center justify-center font-mono text-[9px] font-bold transition-transform group-hover:scale-110"
                  style="background: {p.isHead ? '#f2c672' : p.color}; color: #1d1a16; box-shadow: {nodeRingShadow(p, selectedId === p.id)};"
                >
                  {p.node?.chapterNumber ?? "?"}
                </span>
                <span
                  class="font-mono text-[9px] whitespace-nowrap max-w-[100px] truncate px-1.5 py-0.5 rounded"
                  style="background: {selectedId === p.id ? '#f2c672' : '#27221d'}; color: {selectedId === p.id ? '#1d1a16' : '#f5ead4'};"
                >
                  {p.label}
                </span>
              </button>
            {/if}
          {/each}
        </div>
      </div>

      <div
        class="paper-card-inner p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0"
      >
        {#if selectedNode}
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="font-mono font-bold" style="color: var(--accent);">
                {selectedNode.id}
              </span>
              <span class="font-bold truncate" style="color: var(--ink);">
                {selectedNode.label}
              </span>
              <span
                class="font-mono text-[10px] px-1.5 py-0.5 rounded"
                style="background: #231e19; color: {ROUTE_BRANCH_COLORS[selectedNode.branch]};"
              >
                {selectedNode.branch}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-3 font-mono text-[11px]" style="color: var(--ink-soft);">
              <span>Sanity {selectedNode.stats.sanity}</span>
              <span>Cynicism {selectedNode.stats.cynicism}</span>
              <span>Corporate {selectedNode.stats.corporate}</span>
              <span>{selectedNode.flags.length} {selectedNode.flags.length === 1 ? "flag" : "flags"}</span>
            </div>
          </div>

          <button
            type="button"
            class="paper-btn paper-btn-primary px-3.5 py-2 text-[11px] font-mono shrink-0"
            data-story-checkout-btn
            onclick={handleCheckout}
          >
            git checkout {selectedNode.id}
          </button>
        {:else}
          <p class="m-0 text-xs" style="color: var(--ink-muted);">
            Start playing to record chapters, decisions, and alternate endings on your timeline.
          </p>
        {/if}
      </div>
    </div>
  </DialogContent>
</Dialog>
