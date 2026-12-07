<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/svelte/tabs";
  import { computeWorkingStatus, getActiveWorktree } from "../engine/repo-helpers";
  import type { RepoState } from "../engine/types";

  interface Props {
    repo: RepoState;
    onOpenConflict?: (path: string) => void;
  }

  function unstagedLabel(code: string): string {
    if (code === "?") return "untracked";
    if (code === "!") return "ignored";
    return `wt:${code}`;
  }

  let { repo, onOpenConflict }: Props = $props();

  let inspectedFile = $state<string | null>(null);

  const activeWt = $derived(getActiveWorktree(repo));
  const statuses = $derived(computeWorkingStatus(repo));
  const allFiles = $derived(Object.keys(activeWt.workingTree).sort());
  const statusMap = $derived(new Map(statuses.map((s) => [s.path, s])));
  const inspectedContent = $derived(
    inspectedFile ? (activeWt.workingTree[inspectedFile] ?? null) : null,
  );
  const worktreeList = $derived(Object.values(repo.worktrees));
</script>

<section
  class="flex flex-col h-full min-h-0 rounded-lg border overflow-hidden"
  style="background: var(--surface-panel); border-color: var(--border-hairline);"
  aria-label="Workspace Inspector"
>
  <Tabs defaultValue="files" class="flex flex-col h-full min-h-0">
    <TabsList
      aria-label="Workspace views"
      class="flex items-center gap-1 px-2 py-1.5 border-b text-xs font-mono shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <TabsTab
        value="files"
        class="px-2.5 py-1 rounded cursor-pointer transition-colors data-selected:font-semibold data-selected:bg-[var(--surface-panel)] data-selected:text-[var(--text-primary)]"
        style="color: var(--text-secondary);"
      >
        Files ({allFiles.length})
      </TabsTab>
      <TabsTab
        value="stash"
        class="px-2.5 py-1 rounded cursor-pointer transition-colors data-selected:font-semibold data-selected:bg-[var(--surface-panel)] data-selected:text-[var(--text-primary)]"
        style="color: var(--text-secondary);"
      >
        Stash ({repo.stash.length})
      </TabsTab>
      <TabsTab
        value="reflog"
        class="px-2.5 py-1 rounded cursor-pointer transition-colors data-selected:font-semibold data-selected:bg-[var(--surface-panel)] data-selected:text-[var(--text-primary)]"
        style="color: var(--text-secondary);"
      >
        Reflog ({repo.reflog.length})
      </TabsTab>
      <TabsTab
        value="worktrees"
        class="px-2.5 py-1 rounded cursor-pointer transition-colors data-selected:font-semibold data-selected:bg-[var(--surface-panel)] data-selected:text-[var(--text-primary)]"
        style="color: var(--text-secondary);"
      >
        Worktrees ({worktreeList.length})
      </TabsTab>
    </TabsList>

    <TabsPanel value="files" class="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 text-xs font-mono">
      <div class="space-y-1">
        {#each allFiles as file (file)}
          {const st = $derived(statusMap.get(file))}
          <div
            class="flex items-center justify-between gap-2 px-2 py-1.5 rounded border"
            style="background: var(--surface-desk); border-color: {st?.conflicted ? 'var(--accent-danger)' : 'var(--border-hairline)'};"
          >
            <button
              type="button"
              class="text-left truncate flex-1 cursor-pointer hover:underline"
              style="color: var(--text-primary);"
              onclick={() => (inspectedFile = inspectedFile === file ? null : file)}
            >
              {file}
            </button>

            <div class="flex items-center gap-1.5 shrink-0">
              {#if st?.conflicted}
                <Button
                  class="tactile-btn px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer"
                  style="background: var(--accent-danger); color: #ffffff;"
                  onclick={() => onOpenConflict?.(file)}
                >
                  CONFLICT
                </Button>
              {:else if st}
                {#if st.staged !== " "}
                  <span
                    class="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                    style="background: var(--surface-elevated); color: var(--accent-signal);"
                  >
                    staged:{st.staged}
                  </span>
                {/if}
                {#if st.unstaged !== " "}
                  <span
                    class="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                    style="background: var(--surface-elevated); color: var(--accent-amber);"
                  >
                    {unstagedLabel(st.unstaged)}
                  </span>
                {/if}
              {:else}
                <span style="color: var(--text-muted);">clean</span>
              {/if}
            </div>
          </div>
        {/each}
      </div>

      {#if inspectedFile && inspectedContent !== null}
        <div
          class="rounded border p-2 space-y-1"
          style="background: var(--surface-terminal); border-color: var(--border-strong);"
        >
          <div class="flex items-center justify-between">
            <span class="font-semibold" style="color: var(--accent-cyan);">{inspectedFile}</span>
            <button
              type="button"
              class="text-[11px] cursor-pointer"
              style="color: var(--text-muted);"
              onclick={() => (inspectedFile = null)}
            >
              Close
            </button>
          </div>
          <pre class="m-0 whitespace-pre-wrap break-words text-[11px] leading-relaxed" style="color: var(--text-secondary);">{inspectedContent}</pre>
        </div>
      {/if}
    </TabsPanel>

    <TabsPanel value="stash" class="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5 text-xs font-mono">
      {#if repo.stash.length === 0}
        <p class="m-0" style="color: var(--text-muted);">Stash stack is empty.</p>
      {:else}
        {#each repo.stash as entry, idx (entry.id)}
          <div
            class="px-2.5 py-2 rounded border"
            style="background: var(--surface-desk); border-color: var(--border-hairline);"
          >
            <div style="color: var(--accent-amber);">stash@&#123;{idx}&#125;</div>
            <div style="color: var(--text-primary);">{entry.message}</div>
            {#if Object.keys(entry.untracked).length > 0}
              <div style="color: var(--text-muted);">
                Untracked: {Object.keys(entry.untracked).join(", ")}
              </div>
            {/if}
          </div>
        {/each}
      {/if}
    </TabsPanel>

    <TabsPanel value="reflog" class="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1 text-xs font-mono">
      {#each repo.reflog.slice(0, 15) as entry, idx (`${entry.hash}-${idx}`)}
        <div
          class="px-2 py-1.5 rounded border flex items-baseline gap-2"
          style="background: var(--surface-desk); border-color: var(--border-hairline);"
        >
          <span class="shrink-0" style="color: var(--accent-amber);">{entry.hash}</span>
          <span class="shrink-0" style="color: var(--accent-cyan);">HEAD@&#123;{idx}&#125;</span>
          <span class="truncate" style="color: var(--text-secondary);">{entry.action}: {entry.message}</span>
        </div>
      {/each}
    </TabsPanel>

    <TabsPanel value="worktrees" class="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5 text-xs font-mono">
      {#each worktreeList as wt (wt.id)}
        <div
          class="px-2.5 py-2 rounded border space-y-0.5"
          style="background: var(--surface-desk); border-color: {wt.id === repo.activeWorktreeId ? 'var(--accent-signal)' : 'var(--border-hairline)'};"
        >
          <div class="flex items-center justify-between">
            <span style="color: var(--text-primary);">{wt.path}</span>
            {#if wt.id === repo.activeWorktreeId}
              <span class="text-[10px] font-semibold" style="color: var(--accent-signal);">ACTIVE</span>
            {/if}
          </div>
          <div style="color: var(--text-muted);">
            {wt.head.type === "branch" ? `branch: ${wt.head.name}` : `detached: ${wt.head.commit}`}
            {wt.locked ? " (locked)" : ""}
          </div>
        </div>
      {/each}
    </TabsPanel>
  </Tabs>
</section>
