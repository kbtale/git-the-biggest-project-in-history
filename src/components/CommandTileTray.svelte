<script lang="ts">
  import type { CommandTile } from "../engine/command-tiles";

  interface Props {
    tiles: CommandTile[];
    canPop: boolean;
    onPick: (insert: string) => void;
    onPop: () => void;
  }

  let { tiles, canPop, onPick, onPop }: Props = $props();

  function tileClass(kind: CommandTile["kind"]): string {
    if (kind === "guided") return "paper-tile-chip paper-tile-guided";
    if (kind === "flag") return "paper-tile-chip paper-tile-flag";
    if (kind === "command") return "paper-tile-chip paper-tile-cmd";
    return "paper-tile-chip";
  }
</script>

<section
  class="paper-tile-tray px-3 py-2 border-t flex flex-wrap items-center gap-1.5 overflow-hidden shrink-0"
  aria-label="Clickable command tiles"
  data-command-tile-tray
>
  <span class="font-mono text-[10px] uppercase tracking-wider mr-0.5" style="color: var(--text-muted);">
    Tiles:
  </span>

  {#each tiles as tile (tile.id)}
    <button
      type="button"
      class={tileClass(tile.kind)}
      onclick={() => onPick(tile.insert)}
    >
      {tile.label}
    </button>
  {/each}

  {#if canPop}
    <button
      type="button"
      class="paper-tile-chip paper-tile-undo"
      onclick={onPop}
    >
      Undo token
    </button>
  {/if}
</section>
