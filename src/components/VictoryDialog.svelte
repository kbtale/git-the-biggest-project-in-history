<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { calculateParRating, type MissionDefinition } from "../campaign";

  interface Props {
    open: boolean;
    mission: MissionDefinition;
    commandCount: number;
    hasNext: boolean;
    completedCount: number;
    totalMissions: number;
    onReplay: () => void;
    onNext: () => void;
    onFinishCampaign?: () => void;
  }

  let {
    open = $bindable(),
    mission,
    commandCount,
    hasNext,
    completedCount,
    totalMissions,
    onReplay,
    onNext,
    onFinishCampaign,
  }: Props = $props();

  let copied = $state(false);

  const rating = $derived(calculateParRating(commandCount, mission.par));
  const isFinalBoss = $derived(!hasNext);

  async function copyScorecard() {
    const summary = `Git: The Biggest Project in History | Ch. ${mission.chapterNumber}: ${mission.title} | ${rating.rank} (${"*".repeat(rating.stars)}) | ${commandCount}/${mission.par} cmds | ${completedCount}/${totalMissions} resolved`;
    try {
      await navigator.clipboard.writeText(summary);
      copied = true;
      setTimeout(() => {
        copied = false;
      }, 2000);
    } catch {
      copied = false;
    }
  }
</script>

<Dialog bind:open>
  <DialogBackdrop class="fixed inset-0 bg-black/75 z-50" />
  <DialogContent
    class="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(92vw,560px)] rounded-lg border shadow-2xl overflow-hidden"
    style="background: var(--surface-panel); border-color: var(--accent-signal); color: var(--text-primary);"
  >
    <div
      class="px-5 py-4 border-b space-y-1"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div class="font-mono text-[11px] font-semibold uppercase tracking-widest" style="color: var(--accent-signal);">
        {isFinalBoss ? "CAMPAIGN COMPLETE // STAFF OFFER ISSUED" : "INCIDENT RESOLVED // PIPELINE GREEN"}
      </div>
      <DialogTitle class="text-lg font-semibold m-0">
        Ch. {mission.chapterNumber}: {mission.title}
      </DialogTitle>
      <DialogDescription class="text-xs m-0" style="color: var(--text-secondary);">
        {mission.debrief}
      </DialogDescription>
    </div>

    <div class="p-5 space-y-4">
      <div class="grid grid-cols-3 gap-2.5 font-mono text-center">
        <div
          class="rounded border p-3"
          style="background: var(--surface-desk); border-color: var(--border-hairline);"
        >
          <div class="text-[10px] uppercase" style="color: var(--text-muted);">Commands</div>
          <div class="text-lg font-bold mt-0.5" style="color: var(--text-primary);">
            {commandCount} / {mission.par}
          </div>
        </div>

        <div
          class="rounded border p-3"
          style="background: var(--surface-desk); border-color: var(--border-hairline);"
        >
          <div class="text-[10px] uppercase" style="color: var(--text-muted);">Rating</div>
          <div class="text-lg font-bold mt-0.5" style="color: var(--accent-amber);">
            {"*".repeat(rating.stars)}
          </div>
        </div>

        <div
          class="rounded border p-3"
          style="background: var(--surface-desk); border-color: var(--border-hairline);"
        >
          <div class="text-[10px] uppercase" style="color: var(--text-muted);">Rank</div>
          <div class="text-sm font-bold mt-1" style="color: var(--accent-signal);">
            {rating.rank}
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div class="flex items-center gap-2">
          <Button
            class="tactile-btn px-3 py-1.5 rounded border font-mono text-xs cursor-pointer"
            style="border-color: var(--border-strong); color: var(--text-secondary);"
            onclick={copyScorecard}
          >
            {copied ? "Copied!" : "Copy Scorecard"}
          </Button>
          <Button
            class="tactile-btn px-3 py-1.5 rounded border font-mono text-xs cursor-pointer"
            style="border-color: var(--border-strong); color: var(--text-secondary);"
            onclick={() => {
              open = false;
              onReplay();
            }}
          >
            Replay
          </Button>
        </div>

        <div class="flex items-center gap-2">
          <DialogClose
            class="tactile-btn px-3 py-1.5 rounded border font-mono text-xs cursor-pointer"
            style="border-color: var(--border-hairline); color: var(--text-muted);"
          >
            Inspect DAG
          </DialogClose>
          {#if hasNext}
            <Button
              class="tactile-btn px-4 py-1.5 rounded font-mono text-xs font-semibold cursor-pointer"
              style="background: var(--accent-signal); color: #0d1016;"
              onclick={() => {
                open = false;
                onNext();
              }}
            >
              Next Chapter ->
            </Button>
          {:else if onFinishCampaign}
            <Button
              class="tactile-btn px-4 py-1.5 rounded font-mono text-xs font-semibold cursor-pointer"
              style="background: var(--accent-amber); color: #0d1016;"
              onclick={() => {
                open = false;
                onFinishCampaign();
              }}
            >
              View Epilogue ->
            </Button>
          {/if}
        </div>
      </div>
    </div>
  </DialogContent>
</Dialog>
