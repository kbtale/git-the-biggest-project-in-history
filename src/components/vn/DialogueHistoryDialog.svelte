<script lang="ts">
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";

  export interface DialogueLogEntry {
    id: number;
    speaker: string;
    role?: string;
    text: string;
    isChoice?: boolean;
  }

  interface Props {
    open: boolean;
    entries: DialogueLogEntry[];
  }

  let { open = $bindable(false), entries }: Props = $props();
</script>

<Dialog bind:open>
  <DialogBackdrop class="fixed inset-0 bg-black/75 z-50" />
  <DialogContent
    class="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(94vw,760px)] h-[min(82vh,640px)] flex flex-col rounded-xl border shadow-2xl overflow-hidden"
    style="background: var(--surface-panel); border-color: var(--border-strong); color: var(--text-primary);"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div>
        <DialogTitle class="text-sm font-mono font-semibold m-0">
          Comms Transcript Backlog
        </DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--text-secondary);">
          Every line of dialogue and decision from this chapter.
        </DialogDescription>
      </div>
      <DialogClose
        aria-label="Close transcript"
        class="px-2.5 py-1 rounded border font-mono text-xs cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-secondary);"
      >
        Esc
      </DialogClose>
    </div>

    <div class="flex-1 overflow-auto p-4 space-y-3">
      {#if entries.length === 0}
        <p class="font-mono text-xs m-0" style="color: var(--text-muted);">
          No dialogue recorded yet.
        </p>
      {:else}
        {#each entries as item (item.id)}
          <div
            class="rounded-lg border p-3"
            style="background: {item.isChoice ? 'rgba(52, 211, 153, 0.08)' : 'var(--surface-desk)'}; border-color: {item.isChoice ? 'var(--accent-signal)' : 'var(--border-hairline)'};"
          >
            <div class="flex items-center gap-2 mb-1">
              <span
                class="font-mono text-xs font-bold uppercase tracking-wider"
                style="color: {item.isChoice ? 'var(--accent-signal)' : 'var(--accent-amber)'};"
              >
                {item.speaker}
              </span>
              {#if item.role}
                <span class="font-mono text-[10px]" style="color: var(--text-muted);">
                  {item.role}
                </span>
              {/if}
            </div>
            <p class="text-sm leading-relaxed m-0" style="color: var(--text-primary);">
              {item.text}
            </p>
          </div>
        {/each}
      {/if}
    </div>
  </DialogContent>
</Dialog>
