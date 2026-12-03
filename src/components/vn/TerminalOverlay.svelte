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
  import type {
    MissionDefinition,
    MissionValidation,
    SandboxPreset,
  } from "../../campaign";
  import type { RepoState } from "../../engine/types";
  import { getActiveGuideStep, type VnTerminalStep } from "../../vn";
  import DagVisualizer from "../DagVisualizer.svelte";
  import TerminalConsole, { type TerminalEntry } from "../TerminalConsole.svelte";
  import WorkspaceInspector from "../WorkspaceInspector.svelte";

  interface Props {
    mission: MissionDefinition;
    terminalStep: VnTerminalStep;
    sandbox: SandboxPreset | null;
    repo: RepoState;
    validation: MissionValidation | null;
    entries: TerminalEntry[];
    commandHistory: string[];
    canUndo: boolean;
    onExecute: (command: string) => void;
    onClear: () => void;
    onUndo: () => void;
    onReset: () => void;
    onOpenConflicts: (path?: string) => void;
    onOpenManual: () => void;
    onOpenChapters: () => void;
    onOpenSettings: () => void;
    onReplayScene: () => void;
    onReturnTitle: () => void;
  }

  let {
    mission,
    sandbox,
    repo,
    entries,
    commandHistory,
    canUndo,
    onExecute,
    onClear,
    onUndo,
    onReset,
    onOpenConflicts,
    onOpenManual,
    onReturnTitle,
  }: Props = $props();

  let graphOpen = $state(false);
  let hideGuide = $state(false);
  let terminalRef: TerminalConsole | undefined = $state();

  const activeGuide = $derived(
    sandbox ? null : getActiveGuideStep(mission.id, repo, commandHistory),
  );

  export function focusTerminal() {
    terminalRef?.focusInput();
  }
</script>

{#if sandbox}
  <div class="relative z-20 flex-1 min-h-0 flex flex-col px-3 sm:px-6 pt-12 pb-4 overflow-hidden">
    <div
      class="flex-1 min-h-0 flex flex-col rounded-xl border shadow-2xl overflow-hidden backdrop-blur-md vn-panel-enter"
      style="background: color-mix(in srgb, var(--surface-panel) 94%, transparent); border-color: var(--border-strong);"
    >
      <header
        class="px-4 py-2.5 border-b flex items-center justify-between gap-3 shrink-0"
        style="background: var(--surface-elevated); border-color: var(--border-hairline);"
      >
        <h2 class="text-sm font-mono font-semibold truncate m-0">
          Sandbox: {sandbox.name}
        </h2>
        <div class="flex items-center gap-2 shrink-0">
          <Button
            disabled={!canUndo}
            class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer disabled:opacity-40"
            style="border-color: var(--border-strong); color: var(--text-primary);"
            onclick={onUndo}
          >
            Undo
          </Button>
          <Button
            class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
            style="border-color: var(--border-strong); color: var(--text-primary);"
            onclick={onReset}
          >
            Reset
          </Button>
          <Button
            class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
            style="border-color: var(--border-strong); color: var(--accent-cyan);"
            onclick={onOpenManual}
          >
            Manual
          </Button>
          <Button
            class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
            style="border-color: var(--border-hairline); color: var(--text-secondary);"
            onclick={onReturnTitle}
          >
            Title
          </Button>
        </div>
      </header>

      <div class="flex-1 min-h-0 p-3 grid grid-cols-1 md:grid-cols-12 gap-3 overflow-hidden">
        <div class="md:col-span-7 min-h-0 flex flex-col">
          <TerminalConsole
            bind:this={terminalRef}
            {repo}
            {entries}
            {commandHistory}
            {onExecute}
            {onClear}
          />
        </div>
        <div class="md:col-span-5 min-h-0 flex flex-col gap-3 overflow-hidden">
          <div class="flex-[58] min-h-0">
            <DagVisualizer {repo} onOpenConflicts={() => onOpenConflicts()} />
          </div>
          <div class="flex-[42] min-h-0 hidden sm:block">
            <WorkspaceInspector {repo} onOpenConflict={onOpenConflicts} />
          </div>
        </div>
      </div>
    </div>
  </div>
{:else}
  <div class="relative z-20 flex-1 min-h-0 flex flex-col justify-end px-3 sm:px-6 pb-4 pt-14 overflow-hidden">
    <div
      class="w-full max-w-3xl mx-auto h-[min(78vh,620px)] flex flex-col rounded-xl border shadow-2xl overflow-hidden backdrop-blur-md vn-panel-enter"
      style="background: rgba(10, 15, 24, 0.94); border-color: rgba(148, 163, 184, 0.34); box-shadow: 0 24px 64px rgba(0, 0, 0, 0.78);"
    >
      <header
        class="px-4 py-2.5 border-b flex items-center justify-between gap-3 shrink-0"
        style="background: rgba(15, 22, 34, 0.95); border-color: rgba(148, 163, 184, 0.2);"
      >
        <h2 class="text-xs sm:text-sm font-mono font-semibold truncate m-0 text-white">
          Chapter {mission.chapterNumber}: {mission.title}
        </h2>

        <div class="flex items-center gap-2 shrink-0">
          <Button
            class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
            style="border-color: rgba(148, 163, 184, 0.3); color: #cbd5e1;"
            onclick={() => (graphOpen = true)}
          >
            Graph
          </Button>
          <Button
            class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
            style="border-color: rgba(148, 163, 184, 0.3); color: #cbd5e1;"
            onclick={onReset}
          >
            Reset
          </Button>
          <Button
            class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
            style="border-color: rgba(56, 189, 248, 0.4); color: #7dd3fc;"
            onclick={onOpenManual}
          >
            Manual
          </Button>
          <Button
            class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
            style="border-color: rgba(148, 163, 184, 0.24); color: #94a3b8;"
            onclick={onReturnTitle}
          >
            Title
          </Button>
        </div>
      </header>

      {#if activeGuide}
        <div
          class="px-4 py-3.5 border-b shrink-0 space-y-2"
          style="background: rgba(12, 20, 32, 0.96); border-color: rgba(52, 211, 153, 0.28);"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-xs font-bold" style="color: #34d399;">
              Step {activeGuide.index} of {activeGuide.total}
            </span>
            <button
              type="button"
              class="font-mono text-[11px] cursor-pointer bg-transparent border-0 p-0 hover:underline"
              style="color: #94a3b8;"
              onclick={() => (hideGuide = !hideGuide)}
            >
              {hideGuide ? "Show command" : "Hide command"}
            </button>
          </div>

          <p class="text-sm sm:text-[15px] font-medium leading-snug m-0 text-white">
            {activeGuide.step.instruction}
          </p>

          <p class="text-xs sm:text-[13px] leading-relaxed m-0" style="color: #cbd5e1;">
            {activeGuide.step.explanation}
          </p>

          {#if !hideGuide}
            <div
              class="mt-1 px-3 py-2 rounded-lg border flex flex-wrap items-center gap-2 font-mono text-xs sm:text-[13px]"
              style="background: #070b11; border-color: rgba(245, 185, 66, 0.45);"
            >
              <span style="color: #f5b942;">Type:</span>
              <code class="font-semibold select-all" style="color: #f8fafc;">
                {activeGuide.step.commandToType}
              </code>
            </div>
          {/if}
        </div>
      {/if}

      <div class="flex-1 min-h-0 p-2.5 overflow-hidden flex flex-col">
        <TerminalConsole
          bind:this={terminalRef}
          {repo}
          {entries}
          {commandHistory}
          {onExecute}
          {onClear}
        />
      </div>
    </div>
  </div>

  <Dialog bind:open={graphOpen}>
    <DialogBackdrop class="fixed inset-0 bg-black/75 z-50" />
    <DialogContent
      class="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(94vw,920px)] h-[min(82vh,640px)] flex flex-col rounded-xl border shadow-2xl overflow-hidden"
      style="background: var(--surface-panel); border-color: var(--border-strong); color: var(--text-primary);"
    >
      <div
        class="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
        style="background: var(--surface-elevated); border-color: var(--border-hairline);"
      >
        <div>
          <DialogTitle class="text-sm font-mono font-semibold m-0">
            Repository Graph &amp; Files
          </DialogTitle>
          <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--text-secondary);">
            Live view of commits, branches, and workspace files.
          </DialogDescription>
        </div>
        <DialogClose
          aria-label="Close graph"
          class="px-2.5 py-1 rounded border font-mono text-xs cursor-pointer"
          style="border-color: var(--border-strong); color: var(--text-secondary);"
        >
          Esc
        </DialogClose>
      </div>
      <div class="flex-1 min-h-0 p-3 grid grid-cols-1 md:grid-cols-12 gap-3 overflow-hidden">
        <div class="md:col-span-7 min-h-0">
          <DagVisualizer {repo} onOpenConflicts={() => onOpenConflicts()} />
        </div>
        <div class="md:col-span-5 min-h-0">
          <WorkspaceInspector {repo} onOpenConflict={onOpenConflicts} />
        </div>
      </div>
    </DialogContent>
  </Dialog>
{/if}
