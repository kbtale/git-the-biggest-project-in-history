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
  import { getActiveWorktree } from "../engine/repo-helpers";
  import type { RepoState } from "../engine/types";

  interface Props {
    open: boolean;
    repo: RepoState;
    paths: string[];
    onResolve: (path: string, content: string) => void;
    onClose: () => void;
  }

  let { open = $bindable(), repo, paths, onResolve, onClose }: Props = $props();

  let activePath = $state("");
  let editorContent = $state("");

  const wt = $derived(getActiveWorktree(repo));
  const conflictEntry = $derived.by(() => {
    const entry = activePath ? wt.index[activePath] : undefined;
    return entry?.mode === "conflict" ? entry : null;
  });

  $effect(() => {
    if (open) {
      const first = paths[0] ?? "";
      activePath = first;
      editorContent = first ? (wt.workingTree[first] ?? "") : "";
    }
  });

  function selectPath(path: string) {
    activePath = path;
    editorContent = wt.workingTree[path] ?? "";
  }

  function keepOurs() {
    if (!conflictEntry) return;
    editorContent = conflictEntry.ours ?? "";
  }

  function keepTheirs() {
    if (!conflictEntry) return;
    editorContent = conflictEntry.theirs ?? "";
  }

  function keepBoth() {
    if (!conflictEntry) return;
    const o = conflictEntry.ours ?? "";
    const t = conflictEntry.theirs ?? "";
    const sep = o.endsWith("\n") || o === "" ? "" : "\n";
    editorContent = `${o}${sep}${t}`;
  }

  function handleSave() {
    if (!activePath) return;
    onResolve(activePath, editorContent);
    const remaining = paths.filter((p) => p !== activePath);
    if (remaining.length > 0 && remaining[0]) {
      selectPath(remaining[0]);
    } else {
      open = false;
    }
  }
</script>

<Dialog
  bind:open
  onOpenChange={(nextOpen) => {
    if (!nextOpen) onClose();
  }}
>
  <DialogBackdrop class="fixed inset-0 bg-black/75 z-50" />
  <DialogContent
    class="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(94vw,860px)] max-h-[88vh] flex flex-col rounded-lg border shadow-2xl overflow-hidden"
    style="background: var(--surface-panel); border-color: var(--accent-danger); color: var(--text-primary);"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div>
        <DialogTitle class="text-sm font-semibold m-0 font-mono" style="color: var(--accent-danger);">
          Merge Conflict Resolver
        </DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--text-secondary);">
          Choose Ours, Theirs, Both, or edit manually, save to working tree, then stage with git add.
        </DialogDescription>
      </div>
      <DialogClose
        aria-label="Close conflict resolver"
        class="px-2 py-1 rounded border font-mono text-xs cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-secondary);"
      >
        Esc
      </DialogClose>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 font-mono text-xs">
      {#if paths.length > 1}
        <div class="flex flex-wrap gap-1.5">
          {#each paths as path (path)}
            <button
              type="button"
              class="px-2.5 py-1 rounded border cursor-pointer"
              style="border-color: {path === activePath ? 'var(--accent-danger)' : 'var(--border-hairline)'}; background: {path === activePath ? 'var(--surface-elevated)' : 'var(--surface-desk)'}; color: var(--text-primary);"
              onclick={() => selectPath(path)}
            >
              {path}
            </button>
          {/each}
        </div>
      {/if}

      {#if conflictEntry}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="rounded border overflow-hidden" style="border-color: var(--accent-signal); background: var(--surface-desk);">
            <div class="px-2.5 py-1.5 border-b font-semibold" style="background: var(--surface-elevated); border-color: var(--border-hairline); color: var(--accent-signal);">
              OURS ({conflictEntry.oursLabel})
            </div>
            <pre class="m-0 p-2.5 whitespace-pre-wrap text-[11px]">{conflictEntry.ours ?? "(deleted)"}</pre>
          </div>

          <div class="rounded border overflow-hidden" style="border-color: var(--accent-cyan); background: var(--surface-desk);">
            <div class="px-2.5 py-1.5 border-b font-semibold" style="background: var(--surface-elevated); border-color: var(--border-hairline); color: var(--accent-cyan);">
              THEIRS ({conflictEntry.theirsLabel})
            </div>
            <pre class="m-0 p-2.5 whitespace-pre-wrap text-[11px]">{conflictEntry.theirs ?? "(deleted)"}</pre>
          </div>
        </div>

        {#if conflictEntry.base !== null}
          <div class="rounded border overflow-hidden" style="border-color: var(--border-hairline); background: var(--surface-desk);">
            <div class="px-2.5 py-1 border-b text-[11px]" style="background: var(--surface-elevated); border-color: var(--border-hairline); color: var(--text-muted);">
              COMMON ANCESTOR (BASE)
            </div>
            <pre class="m-0 p-2 whitespace-pre-wrap text-[11px]" style="color: var(--text-muted);">{conflictEntry.base}</pre>
          </div>
        {/if}

        <div class="flex flex-wrap items-center gap-2">
          <Button
            class="tactile-btn px-2.5 py-1 rounded border text-xs cursor-pointer"
            style="border-color: var(--accent-signal); color: var(--accent-signal);"
            onclick={keepOurs}
          >
            Keep Ours
          </Button>
          <Button
            class="tactile-btn px-2.5 py-1 rounded border text-xs cursor-pointer"
            style="border-color: var(--accent-cyan); color: var(--accent-cyan);"
            onclick={keepTheirs}
          >
            Keep Theirs
          </Button>
          <Button
            class="tactile-btn px-2.5 py-1 rounded border text-xs cursor-pointer"
            style="border-color: var(--accent-amber); color: var(--accent-amber);"
            onclick={keepBoth}
          >
            Keep Both
          </Button>
        </div>
      {/if}

      <div class="space-y-1">
        <label for="conflict-editor-textarea" class="block text-[11px]" style="color: var(--text-secondary);">
          Resolved file output ({activePath}):
        </label>
        <textarea
          id="conflict-editor-textarea"
          bind:value={editorContent}
          rows="7"
          spellcheck="false"
          class="w-full rounded border p-2.5 font-mono text-xs leading-relaxed"
          style="background: var(--surface-terminal); border-color: var(--border-strong); color: var(--text-primary);"
        ></textarea>
      </div>
    </div>

    <div
      class="px-4 py-3 border-t flex items-center justify-between gap-2 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <span class="font-mono text-[11px]" style="color: var(--text-muted);">
        After saving, run git add {activePath} and git commit (or git rebase --continue).
      </span>
      <div class="flex items-center gap-2">
        <DialogClose
          class="tactile-btn px-3 py-1.5 rounded border font-mono text-xs cursor-pointer"
          style="border-color: var(--border-strong); color: var(--text-secondary);"
        >
          Cancel
        </DialogClose>
        <Button
          disabled={editorContent.includes("<<<<<<<") || editorContent.includes(">>>>>>>")}
          class="tactile-btn px-3.5 py-1.5 rounded font-mono text-xs font-semibold cursor-pointer disabled:opacity-40"
          style="background: var(--accent-signal); color: #0d1016;"
          onclick={handleSave}
        >
          Save Resolved File
        </Button>
      </div>
    </div>
  </DialogContent>
</Dialog>
