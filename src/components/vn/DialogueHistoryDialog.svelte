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
    onOpenChange: (open: boolean) => void;
    entries: DialogueLogEntry[];
  }

  let { open, onOpenChange, entries }: Props = $props();
</script>

<Dialog {open} {onOpenChange}>
  <DialogBackdrop class="fixed inset-0 bg-[#1e140d]/65 z-50" />
  <DialogContent
    class="paper-panel fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(94vw,760px)] h-[min(82vh,640px)] flex flex-col overflow-hidden"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
      style="background: rgb(61 44 34 / 0.06); border-color: var(--border-hairline);"
    >
      <div>
        <DialogTitle class="text-sm font-bold m-0">Dialogue Transcript</DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--ink-soft);">
          Every line and decision from this chapter.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close transcript" class="paper-btn px-2.5 py-1 text-xs">
        Esc
      </DialogClose>
    </div>

    <div class="flex-1 overflow-auto p-4 space-y-3">
      {#if entries.length === 0}
        <p class="text-sm italic m-0" style="color: var(--ink-muted);">
          No dialogue recorded yet.
        </p>
      {:else}
        {#each entries as item (item.id)}
          <div class="paper-card-inner p-3">
            <div class="flex items-center gap-2 mb-1">
              <span
                class="text-xs font-bold uppercase tracking-wider"
                style="color: {item.isChoice ? 'var(--accent)' : 'var(--teal)'};"
              >
                {item.speaker}
              </span>
              {#if item.role}
                <span class="text-xs italic" style="color: var(--ink-muted);">
                  {item.role}
                </span>
              {/if}
            </div>
            <p class="text-sm leading-relaxed m-0" style="color: var(--ink);">
              {item.text}
            </p>
          </div>
        {/each}
      {/if}
    </div>
  </DialogContent>
</Dialog>
