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
  import type { DiffHunk } from "../engine/types";

  interface Props {
    open: boolean;
    path: string;
    hunks: DiffHunk[];
    onApply: (selectedIds: string[]) => void;
    onClose: () => void;
  }

  let { open, path, hunks, onApply, onClose }: Props = $props();

  let selected = $state<Record<string, boolean>>({});

  $effect(() => {
    if (open) {
      const initial: Record<string, boolean> = {};
      for (let idx = 0; idx < hunks.length; idx++) {
        const h = hunks[idx];
        if (h) initial[h.id] = idx === 0;
      }
      selected = initial;
    }
  });

  const selectedIds = $derived(hunks.filter((h) => selected[h.id]).map((h) => h.id));

  function toggleHunk(id: string) {
    selected = { ...selected, [id]: !selected[id] };
  }

  const LINE_COLOR = { add: "var(--accent-signal)", del: "var(--accent-danger)", context: "var(--text-muted)" } as const;
  const LINE_PREFIX = { add: "+", del: "-", context: " " } as const;

  function handleConfirm() {
    onApply(selectedIds);
  }
</script>

<Dialog
  {open}
  onOpenChange={(nextOpen) => {
    if (!nextOpen) onClose();
  }}
>
  <DialogBackdrop class="fixed inset-0 bg-black/75 z-50" />
  <DialogContent
    class="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(92vw,720px)] max-h-[85vh] flex flex-col rounded-lg border shadow-2xl overflow-hidden"
    style="background: var(--surface-panel); border-color: var(--border-strong); color: var(--text-primary);"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div>
        <DialogTitle class="text-sm font-semibold m-0 font-mono">
          Interactive Patch Staging (git add -p {path})
        </DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--text-secondary);">
          Choose which individual diff hunks enter the staging index. Unchecked hunks stay in your working tree.
        </DialogDescription>
      </div>
      <DialogClose
        aria-label="Close patch stager"
        class="px-2 py-1 rounded border font-mono text-xs cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-secondary);"
      >
        Esc
      </DialogClose>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 font-mono text-xs">
      {#each hunks as hunk, idx (hunk.id)}
        {const checked = $derived(Boolean(selected[hunk.id]))}
        <div
          class="rounded border overflow-hidden"
          style="border-color: {checked ? 'var(--accent-signal)' : 'var(--border-hairline)'}; background: var(--surface-desk);"
        >
          <label
            class="px-3 py-2 border-b flex items-center justify-between gap-2 cursor-pointer select-none"
            style="background: var(--surface-elevated); border-color: var(--border-hairline);"
          >
            <span class="flex items-center gap-2">
              <input
                type="checkbox"
                checked={checked}
                onchange={() => toggleHunk(hunk.id)}
                class="accent-[var(--accent-signal)]"
              />
              <span class="font-semibold" style="color: var(--accent-cyan);">
                Hunk #{idx + 1} {hunk.header}
              </span>
            </span>
            <span style="color: {checked ? 'var(--accent-signal)' : 'var(--text-muted)'};">
              {checked ? "STAGE" : "SKIP"}
            </span>
          </label>
          <div class="p-2.5 space-y-0.5 overflow-x-auto">
            {#each hunk.lines as l, lineIdx (`${hunk.id}-${lineIdx}`)}
              <div
                class="whitespace-pre px-1.5 rounded"
                style="color: {LINE_COLOR[l.kind]};"
              >
                {LINE_PREFIX[l.kind]}{l.text}
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>

    <div
      class="px-4 py-3 border-t flex items-center justify-between gap-2 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <span class="font-mono text-xs" style="color: var(--text-secondary);">
        {selectedIds.length} of {hunks.length} hunk(s) selected
      </span>
      <div class="flex items-center gap-2">
        <DialogClose
          class="tactile-btn px-3 py-1.5 rounded border font-mono text-xs cursor-pointer"
          style="border-color: var(--border-strong); color: var(--text-secondary);"
        >
          Cancel
        </DialogClose>
        <Button
          disabled={selectedIds.length === 0}
          class="tactile-btn px-3.5 py-1.5 rounded font-mono text-xs font-semibold cursor-pointer disabled:opacity-40"
          style="background: var(--accent-signal); color: #0d1016;"
          onclick={handleConfirm}
        >
          Stage Selected Hunks
        </Button>
      </div>
    </div>
  </DialogContent>
</Dialog>
