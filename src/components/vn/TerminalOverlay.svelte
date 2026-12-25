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
  import type { MissionDefinition, SandboxPreset } from "../../campaign";
  import type { GitDisasterAlert } from "../../engine/disaster-detector";
  import type { RepoState } from "../../engine/types";
  import { getActiveGuideStep } from "../../vn";
  import DagVisualizer from "../DagVisualizer.svelte";
  import MiniDagStrip from "../MiniDagStrip.svelte";
  import TerminalConsole, { type TerminalEntry } from "../TerminalConsole.svelte";
  import WorkspaceInspector from "../WorkspaceInspector.svelte";
  import RescueBanner from "./RescueBanner.svelte";

  interface Props {
    mission: MissionDefinition;
    sandbox: SandboxPreset | null;
    repo: RepoState;
    entries: TerminalEntry[];
    commandHistory: string[];
    canUndo: boolean;
    audioEnabled?: boolean;
    tilesEnabled?: boolean;
    onToggleTiles?: () => void;
    disaster?: GitDisasterAlert | null;
    onDismissDisaster?: () => void;
    onExecute: (command: string) => void;
    onClear: () => void;
    onUndo: () => void;
    onReset: () => void;
    onOpenConflicts: (path?: string) => void;
    onOpenManual: () => void;
    onOpenMenu: () => void;
  }

  let {
    mission,
    sandbox,
    repo,
    entries,
    commandHistory,
    canUndo,
    audioEnabled = true,
    tilesEnabled = false,
    onToggleTiles,
    disaster = null,
    onDismissDisaster,
    onExecute,
    onClear,
    onUndo,
    onReset,
    onOpenConflicts,
    onOpenManual,
    onOpenMenu,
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
  <div class="relative z-20 flex-1 min-h-0 flex flex-col px-3 sm:px-6 pt-2 pb-4 overflow-hidden">
    <div class="paper-panel flex-1 min-h-0 flex flex-col overflow-hidden vn-panel-enter">
      <header
        class="px-4 py-2.5 border-b flex items-center justify-between gap-3 shrink-0"
        style="background: rgb(61 44 34 / 0.06); border-color: var(--border-hairline);"
      >
        <h2 class="text-sm font-bold truncate m-0" style="color: var(--ink);">
          Sandbox: {sandbox.name}
        </h2>
        <div class="flex items-center gap-2 shrink-0">
          <Button
            class="paper-btn text-[11px] px-2.5 py-1"
            aria-pressed={tilesEnabled}
            onclick={() => onToggleTiles?.()}
          >
            Tiles
          </Button>
          <Button disabled={!canUndo} class="paper-btn text-[11px] px-2.5 py-1" onclick={onUndo}>
            Undo
          </Button>
          <Button class="paper-btn text-[11px] px-2.5 py-1" onclick={onReset}>
            Reset
          </Button>
          <Button class="paper-btn text-[11px] px-2.5 py-1" onclick={onOpenManual}>
            Manual
          </Button>
          <Button class="paper-btn text-[11px] px-2.5 py-1" onclick={onOpenMenu}>
            Menu
          </Button>
        </div>
      </header>

      {#if disaster}
        <RescueBanner
          {disaster}
          onFillCommand={(cmd) => terminalRef?.setInput(cmd)}
          onDismiss={() => onDismissDisaster?.()}
        />
      {/if}

      <div class="flex-1 min-h-0 p-3 grid grid-cols-1 md:grid-cols-12 gap-3 overflow-hidden">
        <div class="md:col-span-7 min-h-0 flex flex-col">
          <TerminalConsole
            bind:this={terminalRef}
            {repo}
            {entries}
            {commandHistory}
            {audioEnabled}
            {tilesEnabled}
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
  <div class="relative z-20 w-full px-3 sm:px-6 pb-3 sm:pb-5 min-h-0 flex flex-col justify-end">
    <div
      class="paper-panel w-full max-w-4xl mx-auto {tilesEnabled ? 'max-h-[min(74vh,640px)]' : 'max-h-[min(66vh,560px)]'} flex flex-col overflow-hidden vn-panel-enter"
    >
      <header
        class="px-4 py-2.5 border-b flex items-center justify-between gap-3 shrink-0"
        style="background: rgb(61 44 34 / 0.06); border-color: var(--border-hairline);"
      >
        <h2 class="text-xs sm:text-sm font-bold truncate m-0" style="color: var(--ink);">
          Chapter {mission.chapterNumber}: {mission.title}
        </h2>

        <div class="flex items-center gap-2 shrink-0">
          <Button
            class="paper-btn text-[11px] px-2.5 py-1"
            aria-pressed={tilesEnabled}
            onclick={() => onToggleTiles?.()}
          >
            Tiles
          </Button>
          <Button
            class="paper-btn text-[11px] px-2.5 py-1"
            onclick={() => (graphOpen = true)}
          >
            Graph
          </Button>
          <Button class="paper-btn text-[11px] px-2.5 py-1" onclick={onReset}>
            Reset
          </Button>
          <Button class="paper-btn text-[11px] px-2.5 py-1" onclick={onOpenManual}>
            Manual
          </Button>
          <Button class="paper-btn text-[11px] px-2.5 py-1" onclick={onOpenMenu}>
            Menu
          </Button>
        </div>
      </header>

      {#if disaster}
        <RescueBanner
          {disaster}
          onFillCommand={(cmd) => terminalRef?.setInput(cmd)}
          onDismiss={() => onDismissDisaster?.()}
        />
      {/if}

      {#if activeGuide}
        <div
          class="px-4 py-3.5 border-b shrink-0 space-y-2"
          style="border-color: var(--border-hairline);"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="punch-step">
              <span
                class="text-xs font-bold uppercase tracking-wider"
                style="color: var(--moss);"
              >
                Step {activeGuide.index} of {activeGuide.total}
              </span>
              <span class="inline-flex items-center gap-1.5" aria-hidden="true">
                {#each Array.from({ length: activeGuide.total }, (_, i) => i + 1) as stepNum (stepNum)}
                  <span
                    class="punch-hole"
                    class:punch-hole-done={stepNum < activeGuide.index}
                    class:punch-hole-active={stepNum === activeGuide.index}
                  ></span>
                {/each}
              </span>
            </span>
            <button
              type="button"
              class="text-xs cursor-pointer bg-transparent border-0 p-0 hover:underline italic"
              style="color: var(--ink-muted);"
              onclick={() => (hideGuide = !hideGuide)}
            >
              {hideGuide ? "Show command" : "Hide command"}
            </button>
          </div>

          <p class="text-sm sm:text-base font-semibold leading-snug m-0" style="color: var(--ink);">
            {activeGuide.step.instruction}
          </p>

          <p class="text-xs sm:text-sm leading-relaxed m-0" style="color: var(--ink-soft);">
            {activeGuide.step.explanation}
          </p>

          {#if !hideGuide}
            <div
              class="paper-card-inner mt-1 px-3 py-2 flex flex-wrap items-center gap-2 font-mono text-xs sm:text-[13px]"
            >
              <span class="font-bold" style="color: var(--accent);">Type:</span>
              <code class="font-semibold select-all" style="color: var(--ink);">
                {activeGuide.step.commandToType}
              </code>
            </div>
          {/if}
        </div>
      {/if}

      <div class="p-3 min-h-0 flex flex-col gap-2.5 overflow-hidden">
        <MiniDagStrip {repo} onOpenFull={() => (graphOpen = true)} />
        <TerminalConsole
          bind:this={terminalRef}
          {repo}
          {entries}
          {commandHistory}
          compact={true}
          {audioEnabled}
          {tilesEnabled}
          {...(activeGuide && !hideGuide ? { guidedCommand: activeGuide.step.commandToType } : {})}
          {onExecute}
          {onClear}
        />
      </div>
    </div>
  </div>

  <Dialog bind:open={graphOpen}>
    <DialogBackdrop class="fixed inset-0 bg-[#1e140d]/65 z-50" />
    <DialogContent
      class="paper-panel fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(94vw,920px)] h-[min(82vh,640px)] flex flex-col overflow-hidden"
    >
      <div
        class="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
        style="background: rgb(61 44 34 / 0.06); border-color: var(--border-hairline);"
      >
        <div>
          <DialogTitle class="text-sm font-bold m-0">
            Repository Graph &amp; Files
          </DialogTitle>
          <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--ink-soft);">
            Live view of commits, branches, and workspace files.
          </DialogDescription>
        </div>
        <DialogClose aria-label="Close graph" class="paper-btn px-2.5 py-1 text-xs">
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
