<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import type { EndingSummary, PlayerStats } from "../../vn/types";
  import SceneBackdrop from "./SceneBackdrop.svelte";

  interface Props {
    ending: EndingSummary;
    stats: PlayerStats;
    totalStars: number;
    maxStars: number;
    onPlayAgain: () => void;
    onReturnTitle: () => void;
  }

  let { ending, stats, totalStars, maxStars, onPlayAgain, onReturnTitle }: Props = $props();
</script>

<section
  aria-label="Campaign ending"
  class="relative h-screen w-screen overflow-hidden flex items-center justify-center px-4"
  style="background: #070b11; color: #f8fafc;"
>
  <SceneBackdrop
    backdrop={ending.id === "vp-alignment" ? "boardroom" : "rooftop-rain"}
    mood={ending.id === "vp-alignment" ? "keynote-glare" : "noir"}
  />

  <div
    class="relative z-20 w-full max-w-2xl rounded-xl border p-6 sm:p-8 backdrop-blur-md shadow-2xl space-y-5 vn-panel-enter"
    style="background: rgba(10, 15, 24, 0.92); border-color: rgba(245, 185, 66, 0.55);"
  >
    <div>
      <span
        class="font-mono text-[11px] font-bold uppercase tracking-[0.2em] px-2.5 py-0.5 rounded border"
        style="border-color: #34d399; color: #34d399;"
      >
        EPILOGUE // ONE HEAVIG WAY
      </span>
      <h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight mt-3 mb-1 text-white">
        {ending.title}
      </h1>
      <p class="font-mono text-xs m-0" style="color: #f5b942;">
        {ending.subtitle}
      </p>
    </div>

    <div class="space-y-3 text-sm sm:text-base leading-relaxed" style="color: #e2e8f0;">
      {#each ending.paragraphs as para (para)}
        <p class="m-0">{para}</p>
      {/each}
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs">
      <div class="p-3 rounded-lg border" style="background: rgba(15, 23, 38, 0.85); border-color: rgba(52, 211, 153, 0.35);">
        <div class="text-[10px] uppercase" style="color: #94a3b8;">Stars</div>
        <div class="text-base font-bold mt-0.5" style="color: #f5b942;">{totalStars} / {maxStars}</div>
      </div>
      <div class="p-3 rounded-lg border" style="background: rgba(15, 23, 38, 0.85); border-color: rgba(52, 211, 153, 0.35);">
        <div class="text-[10px] uppercase" style="color: #94a3b8;">Sanity</div>
        <div class="text-base font-bold mt-0.5" style="color: #34d399;">{stats.sanity}</div>
      </div>
      <div class="p-3 rounded-lg border" style="background: rgba(15, 23, 38, 0.85); border-color: rgba(167, 139, 250, 0.35);">
        <div class="text-[10px] uppercase" style="color: #94a3b8;">Cynicism</div>
        <div class="text-base font-bold mt-0.5" style="color: #c4b5fd;">{stats.cynicism}</div>
      </div>
      <div class="p-3 rounded-lg border" style="background: rgba(15, 23, 38, 0.85); border-color: rgba(56, 189, 248, 0.35);">
        <div class="text-[10px] uppercase" style="color: #94a3b8;">Corporate</div>
        <div class="text-base font-bold mt-0.5" style="color: #7dd3fc;">{stats.corporate}</div>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-end gap-2.5 pt-2">
      <Button
        class="tactile-btn font-mono text-xs px-4 py-2.5 rounded-lg border cursor-pointer uppercase tracking-wider"
        style="border-color: rgba(148, 163, 184, 0.4); color: #f1f5f9;"
        onclick={onReturnTitle}
      >
        Return to Title
      </Button>
      <Button
        class="tactile-btn font-mono text-xs font-bold px-4 py-2.5 rounded-lg border cursor-pointer uppercase tracking-wider"
        style="background: #34d399; border-color: #34d399; color: #05130e;"
        onclick={onPlayAgain}
      >
        New Game (Try Another Path)
      </Button>
    </div>
  </div>
</section>
