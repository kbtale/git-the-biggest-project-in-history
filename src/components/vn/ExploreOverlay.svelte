<script lang="ts">
  import type { RoomHotspot } from "../../papercraft/room-layouts";

  export interface InspectNote {
    speaker: string;
    role?: string;
    text: string;
  }

  interface Props {
    nearby: RoomHotspot | null;
    inspectNote: InspectNote | null;
    paused: boolean;
    onInteract: (hotspot: RoomHotspot) => void;
    onDismissInspect: () => void;
    onOpenTerminal: () => void;
  }

  let { nearby, inspectNote, paused, onInteract, onDismissInspect, onOpenTerminal }: Props =
    $props();

  const interactLabel = $derived.by(() => {
    if (!nearby) return "";
    return nearby.action.kind === "terminal" ? `Use ${nearby.label}` : nearby.label;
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
      class="paper-panel px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 pointer-events-auto vn-panel-enter"
    >
      <div class="min-w-0">
        {#if nearby}
          <p class="text-xs sm:text-sm font-semibold m-0 truncate" style="color: var(--ink);">
            Near {nearby.label}
          </p>
          <p class="text-[11px] m-0" style="color: var(--ink-muted);">
            Press E to interact, or walk around the room
          </p>
        {:else}
          <p class="text-xs sm:text-sm font-semibold m-0" style="color: var(--ink);">
            Explore the room or walk to the glowing workstation
          </p>
          <p class="text-[11px] m-0" style="color: var(--ink-muted);">
            WASD / Arrow keys to walk, or click anywhere on the floor
          </p>
        {/if}
      </div>

      <div class="flex items-center gap-2 shrink-0">
        {#if nearby}
          <button
            type="button"
            data-explore-interact
            class={nearby.action.kind === "terminal"
              ? "paper-btn-primary text-xs px-3.5 py-1.5"
              : "paper-btn text-xs px-3 py-1.5"}
            onclick={() => onInteract(nearby)}
          >
            [E] {interactLabel}
          </button>
        {/if}
        <button
          type="button"
          class={nearby?.action.kind === "terminal"
            ? "paper-btn text-xs px-3 py-1.5"
            : "paper-btn-primary text-xs px-3.5 py-1.5"}
          onclick={onOpenTerminal}
        >
          Open Terminal
        </button>
      </div>
    </div>
  </div>
</div>
