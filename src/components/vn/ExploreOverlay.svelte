<script lang="ts">
  import type { ProjectedCallout } from "../../papercraft/diorama-engine";
  import type { RoomHotspot } from "../../papercraft/room-layouts";
  import type { VnExploreStep } from "../../vn";

  export interface InspectNote {
    speaker: string;
    role?: string;
    text: string;
  }

  interface Props {
    step: VnExploreStep;
    hasRequiredItem: boolean;
    collectedItems: string[];
    nearby: RoomHotspot | null;
    callout: ProjectedCallout | null;
    inspectNote: InspectNote | null;
    paused: boolean;
    webglAvailable: boolean;
    hotspots: RoomHotspot[];
    onInteract: (hotspot: RoomHotspot) => void;
    onDismissInspect: () => void;
  }

  let {
    step,
    hasRequiredItem,
    collectedItems,
    nearby,
    callout,
    inspectNote,
    paused,
    webglAvailable,
    hotspots,
    onInteract,
    onDismissInspect,
  }: Props = $props();

  function formatActionLabel(hotspot: RoomHotspot): string {
    switch (hotspot.action.kind) {
      case "deliver":
        return `Unlock ${hotspot.label}`;
      case "locked":
        return `Try ${hotspot.label} (Locked)`;
      case "pickup":
        return `Take ${hotspot.action.itemName}`;
      case "inspect":
        return hotspot.label;
    }
  }

  const interactLabel = $derived(nearby ? formatActionLabel(nearby) : "");
  const isPrimaryAction = $derived(
    nearby?.action.kind === "deliver" || nearby?.action.kind === "pickup",
  );
  const currentObjective = $derived(hasRequiredItem ? step.deliverObjective : step.findObjective);
  const showWorldCallout = $derived(
    Boolean(callout?.visible && nearby && callout.id === nearby.id && !inspectNote && !paused),
  );
  const calloutClass = $derived.by(() => {
    if (isPrimaryAction) return "world-callout world-callout-objective";
    if (nearby?.action.kind === "locked") return "world-callout world-callout-locked";
    return "world-callout";
  });

  function handleKeydown(event: KeyboardEvent) {
    if (paused) return;
    if (document.querySelector('[role="dialog"]')) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    if (event.key === "e" || event.key === "E") {
      if (nearby) {
        event.preventDefault();
        onInteract(nearby);
      }
      return;
    }

    if (event.key === "Enter" && inspectNote) {
      event.preventDefault();
      onDismissInspect();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if showWorldCallout && callout && nearby}
  <button
    type="button"
    data-world-callout
    class={calloutClass}
    style="left: {callout.x}px; top: {callout.y}px;"
    onclick={() => onInteract(nearby)}
  >
    <span class="font-mono text-[10px] opacity-85">[E]</span>
    <span>{interactLabel}</span>
  </button>
{/if}

<div class="relative z-20 w-full px-3 sm:px-6 pb-4 sm:pb-6 pointer-events-none">
  <div class="max-w-3xl mx-auto flex flex-col gap-2.5">
    {#if inspectNote}
      <div
        data-explore-inspect
        class="paper-panel px-4 sm:px-5 py-3.5 pointer-events-auto vn-panel-enter"
      >
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <div class="flex items-center gap-2 min-w-0">
            <span
              class="text-xs font-bold uppercase tracking-wider truncate"
              style="color: var(--accent);"
            >
              {inspectNote.speaker}
            </span>
            {#if inspectNote.role}
              <span class="text-[11px] truncate" style="color: var(--ink-muted);">
                {inspectNote.role}
              </span>
            {/if}
          </div>
          <button
            type="button"
            class="paper-btn text-[11px] px-2.5 py-0.5 shrink-0"
            onclick={onDismissInspect}
          >
            Dismiss
          </button>
        </div>
        <p class="text-sm sm:text-[15px] leading-relaxed m-0" style="color: var(--ink);">
          {inspectNote.text}
        </p>
      </div>
    {/if}

    <div
      data-explore-bar
      class="paper-panel px-4 sm:px-5 py-3 flex flex-col gap-2.5 pointer-events-auto vn-panel-enter"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0 flex-1">
          <p class="text-xs sm:text-sm font-semibold m-0" style="color: var(--ink);">
            {currentObjective}
          </p>
          <p class="text-[11px] m-0 mt-0.5" style="color: var(--ink-muted);">
            {nearby
              ? `Near ${nearby.label} - press E or click the action button`
              : "WASD / Arrow keys to walk, or click anywhere on the floor"}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          {#each collectedItems as itemName}
            <span data-explore-item class="pinned-slip">
              Collected: {itemName}
            </span>
          {/each}

          {#if nearby}
            <button
              type="button"
              data-explore-interact
              class={isPrimaryAction
                ? "paper-btn-primary text-xs px-3.5 py-1.5"
                : "paper-btn text-xs px-3 py-1.5"}
              onclick={() => onInteract(nearby)}
            >
              [E] {interactLabel}
            </button>
          {/if}
        </div>
      </div>

      {#if !webglAvailable}
        <div
          data-explore-fallback
          class="flex flex-wrap items-center gap-1.5 pt-2 border-t"
          style="border-color: var(--border-hairline);"
        >
          {#each hotspots as h}
            <button
              type="button"
              class={h.markerStyle === "objective"
                ? "paper-btn-primary text-[11px] px-2.5 py-1"
                : "paper-btn text-[11px] px-2.5 py-1"}
              onclick={() => onInteract(h)}
            >
              {h.label}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>
