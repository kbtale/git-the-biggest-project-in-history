<script lang="ts">
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
  } from "@ui-sdk/svelte/dialog";
  import { Field, FieldLabel } from "@ui-sdk/svelte/field";
  import { Input } from "@ui-sdk/svelte/input";
  import { type CommandSpec, GIT_COMMAND_CATALOG } from "../engine/flag-catalog";

  type CategoryFilter = "all" | CommandSpec["category"];

  const CATEGORIES: Array<{ value: CategoryFilter; label: string }> = [
    { value: "all", label: "All" },
    { value: "inspection", label: "Inspection" },
    { value: "staging", label: "Staging" },
    { value: "branching", label: "Branching" },
    { value: "history", label: "History" },
    { value: "remotes", label: "Remotes" },
    { value: "advanced", label: "Advanced" },
  ];

  interface Props {
    open?: boolean;
    hideTrigger?: boolean;
  }

  let { open = $bindable(false), hideTrigger = false }: Props = $props();

  let query = $state("");
  let category = $state<CategoryFilter>("all");

  const filteredCommands = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return GIT_COMMAND_CATALOG.filter((cmd) => {
      if (category !== "all" && cmd.category !== category) return false;
      if (!q) return true;
      if (cmd.name.toLowerCase().includes(q) || cmd.summary.toLowerCase().includes(q)) return true;
      return cmd.flags.some(
        (f) =>
          f.canonical.toLowerCase().includes(q) ||
          f.aliases.some((a) => a.toLowerCase().includes(q)) ||
          f.description.toLowerCase().includes(q),
      );
    });
  });

  const totalFlags = GIT_COMMAND_CATALOG.reduce((sum, cmd) => sum + cmd.flags.length, 0);
</script>

<Dialog bind:open>
  {#if !hideTrigger}
    <DialogTrigger
      class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
      style="border-color: var(--border-strong); color: var(--accent-cyan);"
    >
      Field Manual
    </DialogTrigger>
  {/if}
  <DialogBackdrop class="fixed inset-0 bg-black/75 z-50" />
  <DialogContent
    class="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(95vw,920px)] h-[min(88vh,760px)] flex flex-col rounded-lg border shadow-2xl overflow-hidden"
    style="background: var(--surface-panel); border-color: var(--border-strong); color: var(--text-primary);"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div>
        <DialogTitle class="text-sm font-semibold m-0 font-mono">
          Heavig Corp Git Command &amp; Flag Field Manual ({GIT_COMMAND_CATALOG.length} commands, {totalFlags}+ flags)
        </DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--text-secondary);">
          Search by command, short/long flag (--force-with-lease, -S, -p, --onto), or concept. You can also run git &lt;cmd&gt; --help in the terminal.
        </DialogDescription>
      </div>
      <DialogClose
        aria-label="Close field manual"
        class="px-2 py-1 rounded border font-mono text-xs cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-secondary);"
      >
        Esc
      </DialogClose>
    </div>

    <div
      class="px-4 py-3 border-b space-y-2.5 shrink-0"
      style="background: var(--surface-desk); border-color: var(--border-hairline);"
    >
      <Field class="flex flex-col gap-1">
        <FieldLabel class="text-[11px] font-mono uppercase tracking-wider" style="color: var(--text-muted);">
          Filter commands or flags
        </FieldLabel>
        <Input
          bind:value={query}
          placeholder="Search e.g. --onto, -S, autosquash, rerere, filter-repo..."
          class="w-full rounded border px-3 py-1.5 font-mono text-xs"
          style="background: var(--surface-panel); border-color: var(--border-strong); color: var(--text-primary);"
        />
      </Field>

      <div class="flex flex-wrap gap-1.5 font-mono text-[11px]">
        {#each CATEGORIES as cat (cat.value)}
          <button
            type="button"
            class="px-2.5 py-1 rounded border cursor-pointer"
            style="border-color: {category === cat.value ? 'var(--accent-cyan)' : 'var(--border-hairline)'}; background: {category === cat.value ? 'var(--surface-elevated)' : 'transparent'}; color: {category === cat.value ? 'var(--accent-cyan)' : 'var(--text-secondary)'};"
            onclick={() => (category = cat.value)}
          >
            {cat.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
      {#each filteredCommands as cmd (cmd.name)}
        <article
          class="rounded-lg border p-3 space-y-2"
          style="background: var(--surface-desk); border-color: var(--border-hairline);"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <div class="flex items-center gap-2 font-mono">
              <span class="text-sm font-semibold" style="color: var(--accent-signal);">git {cmd.name}</span>
              <span
                class="text-[10px] uppercase px-1.5 py-0.5 rounded border"
                style="border-color: var(--border-hairline); color: var(--text-muted);"
              >
                {cmd.category}
              </span>
            </div>
            <span class="font-mono text-[11px]" style="color: var(--text-muted);">
              Affects: {cmd.areas.join(", ")}
            </span>
          </div>

          <p class="m-0 text-xs" style="color: var(--text-secondary);">{cmd.summary}</p>
          <div
            class="rounded border px-2.5 py-1.5 font-mono text-[11px] overflow-x-auto"
            style="background: var(--surface-terminal); border-color: var(--border-hairline); color: var(--accent-amber);"
          >
            {cmd.usage}
          </div>

          {#if cmd.flags.length > 0}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-1.5 pt-1">
              {#each cmd.flags as flag (flag.canonical)}
                <div
                  class="px-2 py-1.5 rounded border text-[11px] space-y-0.5"
                  style="background: var(--surface-panel); border-color: var(--border-hairline);"
                >
                  <div class="font-mono font-semibold" style="color: var(--accent-cyan);">
                    {flag.aliases.join(", ")}{flag.valueHint ? ` ${flag.valueHint}` : ""}
                  </div>
                  <div style="color: var(--text-secondary);">{flag.description}</div>
                </div>
              {/each}
            </div>
          {/if}

          {#if cmd.examples.length > 0}
            <div class="pt-1 flex flex-wrap gap-1.5 font-mono text-[11px]">
              {#each cmd.examples as ex (ex)}
                <span
                  class="px-2 py-0.5 rounded border"
                  style="background: var(--surface-panel); border-color: var(--border-hairline); color: var(--text-muted);"
                >
                  $ {ex}
                </span>
              {/each}
            </div>
          {/if}
        </article>
      {/each}

      {#if filteredCommands.length === 0}
        <p class="font-mono text-xs text-center py-8" style="color: var(--text-muted);">
          No Git commands or flags matched "{query}".
        </p>
      {/if}
    </div>
  </DialogContent>
</Dialog>
