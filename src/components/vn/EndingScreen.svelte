<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import type { EndingSummary, PlayerStats } from "../../vn/types";

  interface Props {
    ending: EndingSummary;
    stats: PlayerStats;
    totalStars: number;
    maxStars: number;
    onOpenTimeline: () => void;
    onPlayAgain: () => void;
    onReturnTitle: () => void;
  }

  let { ending, stats, totalStars, maxStars, onOpenTimeline, onPlayAgain, onReturnTitle }: Props =
    $props();
</script>

<section
  aria-label="Campaign ending"
  class="relative z-20 h-screen w-screen overflow-y-auto flex items-center justify-center px-4 py-6 bg-[#1e140d]/22"
>
  <div class="paper-panel w-full max-w-2xl p-6 sm:p-8 space-y-5 vn-panel-enter">
    <div class="paper-neatline p-5 sm:p-6 space-y-5">
      <div>
        <h1
          class="text-2xl sm:text-3xl font-bold tracking-tight mt-0 mb-1"
          style="color: var(--ink);"
        >
          {ending.title}
        </h1>
        <p class="text-sm italic m-0" style="color: var(--accent);">
          {ending.subtitle}
        </p>
      </div>

      <div class="space-y-3 text-base leading-relaxed" style="color: var(--ink-soft);">
        {#each ending.paragraphs as para (para)}
          <p class="m-0">{para}</p>
        {/each}
      </div>

      {#if ending.recap.length > 0}
        <div class="paper-card-inner p-3.5 space-y-1.5">
          <div class="text-[10px] font-bold uppercase tracking-wider" style="color: var(--accent);">
            Pivotal Choices &amp; Ramifications
          </div>
          <ul class="m-0 pl-4 space-y-1 text-xs sm:text-sm" style="color: var(--ink-soft);">
            {#each ending.recap as item (item)}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
      {/if}

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div class="paper-card-inner p-3">
          <div class="text-[10px] uppercase tracking-wider" style="color: var(--ink-muted);">
            Stars
          </div>
          <div class="text-base font-bold mt-0.5 italic" style="color: var(--amber);">
            {totalStars} / {maxStars}
          </div>
        </div>
        <div class="paper-card-inner p-3">
          <div class="text-[10px] uppercase tracking-wider" style="color: var(--ink-muted);">
            Sanity
          </div>
          <div class="text-base font-bold mt-0.5 italic" style="color: var(--moss);">
            {stats.sanity}
          </div>
        </div>
        <div class="paper-card-inner p-3">
          <div class="text-[10px] uppercase tracking-wider" style="color: var(--ink-muted);">
            Cynicism
          </div>
          <div class="text-base font-bold mt-0.5 italic" style="color: var(--plum);">
            {stats.cynicism}
          </div>
        </div>
        <div class="paper-card-inner p-3">
          <div class="text-[10px] uppercase tracking-wider" style="color: var(--ink-muted);">
            Corporate
          </div>
          <div class="text-base font-bold mt-0.5 italic" style="color: var(--teal);">
            {stats.corporate}
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-end gap-3 pt-2">
        <Button class="paper-btn px-4 py-2.5 text-xs" onclick={onOpenTimeline}>
          Checkout Branch
        </Button>
        <Button class="paper-btn px-4 py-2.5 text-xs" onclick={onReturnTitle}>
          Return to Title
        </Button>
        <Button class="paper-btn paper-btn-primary px-4 py-2.5 text-xs" onclick={onPlayAgain}>
          New Game
        </Button>
      </div>
    </div>
  </div>
</section>
