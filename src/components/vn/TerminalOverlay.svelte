<script lang="ts">
  import {
    Accordion,
    AccordionHeader,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
  } from "@ui-sdk/svelte/accordion";
  import { Button } from "@ui-sdk/svelte/button";
  import type {
    MissionDefinition,
    MissionValidation,
    SandboxPreset,
  } from "../../campaign";
  import type { RepoState } from "../../engine/types";
  import type { VnTerminalStep } from "../../vn/types";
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
    terminalStep,
    sandbox,
    repo,
    validation,
    entries,
    commandHistory,
    canUndo,
    onExecute,
    onClear,
    onUndo,
    onReset,
    onOpenConflicts,
    onOpenManual,
    onOpenChapters,
    onOpenSettings,
    onReplayScene,
    onReturnTitle,
  }: Props = $props();

  type LayoutTab = "split" | "terminal" | "graph" | "files";
  let activeTab = $state<LayoutTab>("split");
  let hintsOpen = $state(false);
  let openHints = $state<string[]>([]);
  let terminalRef: TerminalConsole | undefined = $state();

  export function focusTerminal() {
    terminalRef?.focusInput();
  }
</script>

<div class="relative z-20 flex-1 min-h-0 flex flex-col px-2.5 sm:px-5 pt-11 pb-2.5 sm:pb-4 overflow-hidden">
  <div
    class="flex-1 min-h-0 flex flex-col rounded-xl border shadow-2xl overflow-hidden backdrop-blur-md vn-panel-enter"
    style="background: color-mix(in srgb, var(--surface-panel) 94%, transparent); border-color: var(--border-strong); box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);"
  >
    <header
      class="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div class="flex items-center gap-2 min-w-0">
        <span
          class="font-mono text-[10px] font-bold uppercase tracking-[0.18em] px-2 py-0.5 rounded border shrink-0"
          style="border-color: var(--accent-signal); color: var(--accent-signal);"
        >
          {sandbox ? "SANDBOX LAB" : `CH ${mission.chapterNumber}`}
        </span>
        <h2 class="text-xs sm:text-sm font-mono font-semibold truncate m-0">
          {sandbox ? sandbox.name : terminalStep.title}
        </h2>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        {#if !sandbox}
          <span
            class="font-mono text-[11px] px-2 py-0.5 rounded border"
            style="background: var(--surface-desk); border-color: var(--border-hairline); color: var(--text-secondary);"
          >
            Cmds {commandHistory.length} / Par {mission.par}
          </span>
        {/if}

        <div
          class="inline-flex rounded border overflow-hidden font-mono text-[11px]"
          style="border-color: var(--border-strong); background: var(--surface-desk);"
        >
          {#each [
            { id: "split", label: "Split" },
            { id: "terminal", label: "Terminal" },
            { id: "graph", label: "DAG" },
            { id: "files", label: "Files" },
          ] as tab (tab.id)}
            <button
              type="button"
              class="px-2 py-1 cursor-pointer border-0 font-mono text-[11px]"
              style="background: {activeTab === tab.id ? 'var(--accent-amber)' : 'transparent'}; color: {activeTab === tab.id ? '#0b0e14' : 'var(--text-secondary)'}; font-weight: {activeTab === tab.id ? '700' : '500'};"
              onclick={() => (activeTab = tab.id as LayoutTab)}
            >
              {tab.label}
            </button>
          {/each}
        </div>

        <Button
          disabled={!canUndo}
          class="tactile-btn font-mono text-[11px] px-2 py-1 rounded border cursor-pointer disabled:opacity-40"
          style="border-color: var(--border-strong); color: var(--text-primary);"
          onclick={onUndo}
        >
          Undo
        </Button>

        <Button
          class="tactile-btn font-mono text-[11px] px-2 py-1 rounded border cursor-pointer"
          style="border-color: var(--border-strong); color: var(--text-primary);"
          onclick={onReset}
        >
          Reset
        </Button>

        {#if !sandbox}
          <Button
            class="tactile-btn font-mono text-[11px] px-2 py-1 rounded border cursor-pointer"
            style="border-color: {hintsOpen ? 'var(--accent-amber)' : 'var(--border-strong)'}; color: var(--accent-amber);"
            onclick={() => (hintsOpen = !hintsOpen)}
          >
            {hintsOpen ? "Hide Hints" : "Hints"}
          </Button>

          <Button
            class="tactile-btn font-mono text-[11px] px-2 py-1 rounded border cursor-pointer"
            style="border-color: var(--border-strong); color: var(--text-secondary);"
            onclick={onReplayScene}
          >
            Story
          </Button>
        {/if}

        <Button
          class="tactile-btn font-mono text-[11px] px-2 py-1 rounded border cursor-pointer"
          style="border-color: var(--border-strong); color: var(--accent-cyan);"
          onclick={onOpenManual}
        >
          Manual
        </Button>

        <Button
          class="tactile-btn font-mono text-[11px] px-2 py-1 rounded border cursor-pointer"
          style="border-color: var(--border-strong); color: var(--text-secondary);"
          onclick={onOpenChapters}
        >
          Chapters
        </Button>

        <Button
          class="tactile-btn font-mono text-[11px] px-2 py-1 rounded border cursor-pointer"
          style="border-color: var(--border-strong); color: var(--text-secondary);"
          onclick={onOpenSettings}
        >
          Settings
        </Button>

        <Button
          class="tactile-btn font-mono text-[11px] px-2 py-1 rounded border cursor-pointer"
          style="border-color: var(--border-hairline); color: var(--text-muted);"
          onclick={onReturnTitle}
        >
          Title
        </Button>
      </div>
    </header>

    <div
      class="px-3.5 py-2.5 border-b shrink-0 space-y-2"
      style="background: var(--surface-desk); border-color: var(--border-hairline);"
    >
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div class="min-w-0 space-y-1">
          <p class="text-xs sm:text-[13px] leading-snug m-0" style="color: var(--text-primary);">
            <span class="font-mono font-bold uppercase tracking-wider mr-1.5" style="color: var(--accent-amber);">
              INVESTIGATION:
            </span>
            {sandbox ? sandbox.description : terminalStep.investigationBrief}
          </p>
          {#if !sandbox}
            <p class="font-mono text-[11px] leading-snug m-0" style="color: var(--accent-cyan);">
              {terminalStep.commandGuidance}
            </p>
          {/if}
        </div>

        {#if !sandbox && validation}
          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
            {#each validation.objectives as obj (obj.id)}
              <span
                class="font-mono text-[11px] px-2 py-0.5 rounded border inline-flex items-center gap-1.5"
                style="background: var(--surface-panel); border-color: {obj.passed ? 'var(--accent-signal)' : 'var(--border-hairline)'}; color: {obj.passed ? 'var(--accent-signal)' : 'var(--text-secondary)'};"
              >
                <span>{obj.passed ? "[OK]" : "[ ]"}</span>
                <span>{obj.label}</span>
              </span>
            {/each}
          </div>
        {/if}
      </div>

      {#if hintsOpen && !sandbox}
        <div
          class="rounded border p-2"
          style="background: var(--surface-panel); border-color: var(--border-strong);"
        >
          <Accordion bind:value={openHints} multiple class="space-y-1.5">
            <AccordionItem
              value="nudge"
              class="rounded border overflow-hidden"
              style="background: var(--surface-desk); border-color: var(--border-hairline);"
            >
              <AccordionHeader class="m-0">
                <AccordionTrigger
                  class="w-full py-1.5 px-2.5 text-left text-xs font-mono flex items-center justify-between cursor-pointer"
                  style="color: var(--accent-amber);"
                >
                  <span>Hint 1: Gentle Nudge</span>
                  <span>{openHints.includes("nudge") ? "-" : "+"}</span>
                </AccordionTrigger>
              </AccordionHeader>
              <AccordionPanel class="px-2.5 pb-2 text-xs" style="color: var(--text-secondary);">
                {mission.hints.nudge}
              </AccordionPanel>
            </AccordionItem>

            <AccordionItem
              value="concept"
              class="rounded border overflow-hidden"
              style="background: var(--surface-desk); border-color: var(--border-hairline);"
            >
              <AccordionHeader class="m-0">
                <AccordionTrigger
                  class="w-full py-1.5 px-2.5 text-left text-xs font-mono flex items-center justify-between cursor-pointer"
                  style="color: var(--accent-cyan);"
                >
                  <span>Hint 2: Git Concept &amp; Flags</span>
                  <span>{openHints.includes("concept") ? "-" : "+"}</span>
                </AccordionTrigger>
              </AccordionHeader>
              <AccordionPanel class="px-2.5 pb-2 text-xs" style="color: var(--text-secondary);">
                {mission.hints.concept}
              </AccordionPanel>
            </AccordionItem>

            <AccordionItem
              value="solution"
              class="rounded border overflow-hidden"
              style="background: var(--surface-desk); border-color: var(--border-hairline);"
            >
              <AccordionHeader class="m-0">
                <AccordionTrigger
                  class="w-full py-1.5 px-2.5 text-left text-xs font-mono flex items-center justify-between cursor-pointer"
                  style="color: var(--accent-signal);"
                >
                  <span>Hint 3: Exact Command Pattern</span>
                  <span>{openHints.includes("solution") ? "-" : "+"}</span>
                </AccordionTrigger>
              </AccordionHeader>
              <AccordionPanel class="px-2.5 pb-2 font-mono text-[11px]" style="color: var(--text-primary);">
                {mission.hints.commandExample}
              </AccordionPanel>
            </AccordionItem>
          </Accordion>
        </div>
      {/if}
    </div>

    <div class="flex-1 min-h-0 p-2.5 overflow-hidden flex flex-col gap-2.5">
      {#if activeTab === "split"}
        <div class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2.5 overflow-hidden">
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
          <div class="md:col-span-5 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            <div class="flex-[58] min-h-0">
              <DagVisualizer {repo} onOpenConflicts={() => onOpenConflicts()} />
            </div>
            <div class="flex-[42] min-h-0 hidden sm:block">
              <WorkspaceInspector {repo} onOpenConflict={onOpenConflicts} />
            </div>
          </div>
        </div>
      {:else if activeTab === "terminal"}
        <div class="flex-1 min-h-0">
          <TerminalConsole
            bind:this={terminalRef}
            {repo}
            {entries}
            {commandHistory}
            {onExecute}
            {onClear}
          />
        </div>
      {:else if activeTab === "graph"}
        <div class="flex-1 min-h-0">
          <DagVisualizer {repo} onOpenConflicts={() => onOpenConflicts()} />
        </div>
      {:else}
        <div class="flex-1 min-h-0">
          <WorkspaceInspector {repo} onOpenConflict={onOpenConflicts} />
        </div>
      {/if}
    </div>
  </div>
</div>
