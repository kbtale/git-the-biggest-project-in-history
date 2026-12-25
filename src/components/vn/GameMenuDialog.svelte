<script lang="ts">
  import {
    Dialog,
    DialogBackdrop,
    DialogContent,
    DialogDescription,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    canOpenHistory: boolean;
    onOpenHistory: () => void;
    onOpenChapters: () => void;
    onOpenTimeline: () => void;
    onOpenManual: () => void;
    onOpenSettings: () => void;
    onReturnTitle: () => void;
  }

  let {
    open,
    onOpenChange,
    canOpenHistory,
    onOpenHistory,
    onOpenChapters,
    onOpenTimeline,
    onOpenManual,
    onOpenSettings,
    onReturnTitle,
  }: Props = $props();

  function pick(action: () => void) {
    onOpenChange(false);
    action();
  }
</script>

<Dialog {open} {onOpenChange}>
  <DialogBackdrop class="fixed inset-0 bg-[#1e140d]/60 z-50" />
  <DialogContent
    class="paper-panel fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(90vw,340px)] p-6 space-y-4"
  >
    <div class="text-center space-y-1">
      <DialogTitle class="text-lg font-bold tracking-wide m-0">Menu</DialogTitle>
      <DialogDescription class="text-xs italic m-0" style="color: var(--ink-muted);">
        Press Esc to return to the game
      </DialogDescription>
    </div>

    <div class="flex flex-col gap-2">
      <button
        type="button"
        class="paper-btn paper-btn-primary w-full py-2.5 text-xs"
        onclick={() => onOpenChange(false)}
      >
        Resume
      </button>

      {#if canOpenHistory}
        <button
          type="button"
          class="paper-btn w-full py-2 text-xs"
          onclick={() => pick(onOpenHistory)}
        >
          History
        </button>
      {/if}

      <button
        type="button"
        class="paper-btn w-full py-2 text-xs"
        onclick={() => pick(onOpenChapters)}
      >
        Chapters
      </button>

      <button
        type="button"
        class="paper-btn w-full py-2 text-xs"
        onclick={() => pick(onOpenTimeline)}
      >
        Timeline
      </button>

      <button
        type="button"
        class="paper-btn w-full py-2 text-xs"
        onclick={() => pick(onOpenManual)}
      >
        Field Manual
      </button>

      <button
        type="button"
        class="paper-btn w-full py-2 text-xs"
        onclick={() => pick(onOpenSettings)}
      >
        Settings
      </button>

      <button
        type="button"
        class="paper-btn w-full py-2 text-xs"
        style="color: var(--ink-muted);"
        onclick={() => pick(onReturnTitle)}
      >
        Title Screen
      </button>
    </div>
  </DialogContent>
</Dialog>
