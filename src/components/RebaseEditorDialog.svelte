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
  import type { RebaseAction, RebaseTodoItem } from "../engine/types";

  interface Props {
    open: boolean;
    base: string;
    items: RebaseTodoItem[];
    autosquash: boolean;
    onApply: (items: RebaseTodoItem[]) => void;
    onAbort: () => void;
  }

  let { open, base, items, autosquash, onApply, onAbort }: Props = $props();

  const ACTIONS: RebaseAction[] = ["pick", "reword", "edit", "squash", "fixup", "drop"];

  let draft = $state<RebaseTodoItem[]>([]);

  $effect(() => {
    if (open) {
      draft = items.map((item) => ({ ...item }));
    }
  });

  function borderColorFor(action: RebaseAction): string {
    if (action === "drop") return "var(--accent-danger)";
    if (action === "fixup" || action === "squash") return "var(--accent-cyan)";
    return "var(--border-hairline)";
  }

  function setAction(index: number, action: RebaseAction) {
    draft = draft.map((item, i) => (i === index ? { ...item, action } : item));
  }

  function setMessage(index: number, message: string) {
    draft = draft.map((item, i) => (i === index ? { ...item, message } : item));
  }

  function moveRow(index: number, direction: -1 | 1) {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= draft.length) return;
    const next = [...draft];
    const current = next[index];
    const swapped = next[nextIdx];
    if (!current || !swapped) return;
    next[index] = swapped;
    next[nextIdx] = current;
    draft = next;
  }

  function handleExecute() {
    onApply(draft);
  }

  function handleAbort() {
    onAbort();
  }
</script>

<Dialog
  {open}
  onOpenChange={(nextOpen) => {
    if (!nextOpen) onAbort();
  }}
>
  <DialogBackdrop class="fixed inset-0 bg-black/75 z-50" />
  <DialogContent
    class="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(94vw,820px)] max-h-[86vh] flex flex-col rounded-lg border shadow-2xl overflow-hidden"
    style="background: var(--surface-panel); border-color: var(--accent-amber); color: var(--text-primary);"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div>
        <DialogTitle class="text-sm font-semibold m-0 font-mono" style="color: var(--accent-amber);">
          Interactive Rebase Plan (onto {base || "root"}{autosquash ? " --autosquash" : ""})
        </DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--text-secondary);">
          Commits replay top-to-bottom. Reorder rows, squash/fixup into the previous commit, reword messages, or drop noise.
        </DialogDescription>
      </div>
      <DialogClose
        aria-label="Close rebase editor"
        class="px-2 py-1 rounded border font-mono text-xs cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-secondary);"
      >
        Esc
      </DialogClose>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-2 font-mono text-xs">
      {#each draft as item, idx (`${item.hash}-${idx}`)}
        <div
          class="p-2.5 rounded border space-y-2"
          style="background: var(--surface-desk); border-color: {borderColorFor(item.action)}; opacity: {item.action === 'drop' ? 0.65 : 1};"
        >
          <div class="flex flex-wrap items-center gap-2">
            <select
              aria-label="Action for commit {item.hash}"
              value={item.action}
              onchange={(e) => setAction(idx, (e.currentTarget.value as RebaseAction))}
              class="rounded border px-2 py-1 font-mono text-xs"
              style="background: var(--surface-elevated); border-color: var(--border-strong); color: var(--text-primary);"
            >
              {#each ACTIONS as act (act)}
                <option value={act}>{act}</option>
              {/each}
            </select>

            <span class="font-semibold shrink-0" style="color: var(--accent-amber);">{item.hash}</span>
            <span class="flex-1 truncate" style="color: var(--text-primary);">
              {item.message.split("\n")[0]}
            </span>

            <div class="flex items-center gap-1 shrink-0">
              <Button
                aria-label="Move commit {item.hash} up"
                disabled={idx === 0}
                class="tactile-btn px-2 py-0.5 rounded border text-[11px] cursor-pointer disabled:opacity-35"
                style="border-color: var(--border-strong); color: var(--text-secondary);"
                onclick={() => moveRow(idx, -1)}
              >
                Up
              </Button>
              <Button
                aria-label="Move commit {item.hash} down"
                disabled={idx === draft.length - 1}
                class="tactile-btn px-2 py-0.5 rounded border text-[11px] cursor-pointer disabled:opacity-35"
                style="border-color: var(--border-strong); color: var(--text-secondary);"
                onclick={() => moveRow(idx, 1)}
              >
                Down
              </Button>
            </div>
          </div>

          {#if item.action === "reword"}
            <input
              type="text"
              aria-label="New commit message for {item.hash}"
              value={item.message}
              oninput={(e) => setMessage(idx, e.currentTarget.value)}
              class="w-full rounded border px-2.5 py-1.5 font-mono text-xs"
              style="background: var(--surface-terminal); border-color: var(--accent-cyan); color: var(--text-primary);"
            />
          {/if}
        </div>
      {/each}
    </div>

    <div
      class="px-4 py-3 border-t flex items-center justify-between gap-2 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <Button
        class="tactile-btn px-3 py-1.5 rounded border font-mono text-xs cursor-pointer"
        style="border-color: var(--accent-danger); color: var(--accent-danger);"
        onclick={handleAbort}
      >
        Abort Rebase
      </Button>
      <Button
        class="tactile-btn px-4 py-1.5 rounded font-mono text-xs font-semibold cursor-pointer"
        style="background: var(--accent-signal); color: #0d1016;"
        onclick={handleExecute}
      >
        Execute Rebase Plan
      </Button>
    </div>
  </DialogContent>
</Dialog>
