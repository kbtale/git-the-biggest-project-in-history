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
    SpeakerId,
  } from "../campaign";

  interface Props {
    mission: MissionDefinition;
    validation: MissionValidation | null;
    sandbox: SandboxPreset | null;
    onRunSample?: (cmd: string) => void;
    onOpenVictory?: () => void;
  }

  let { mission, validation, sandbox, onRunSample, onOpenVictory }: Props = $props();

  let openHints = $state<string[]>([]);

  $effect(() => {
    if (mission.id || sandbox?.id) {
      openHints = [];
    }
  });

  function speakerAccent(speaker: SpeakerId): string {
    switch (speaker) {
      case "maren":
        return "var(--accent-cyan)";
      case "trevor":
        return "var(--accent-amber)";
      case "gavin":
        return "var(--accent-violet)";
      case "gate":
        return "var(--accent-danger)";
    }
  }

  function speakerTag(speaker: SpeakerId): string {
    switch (speaker) {
      case "maren":
        return "MV";
      case "trevor":
        return "TS";
      case "gavin":
        return "GV";
      case "gate":
        return "CI";
    }
  }

  const sandboxSnippets = [
    "git status -sb",
    "git log --oneline --graph --all",
    "git branch -vv",
    "git reflog",
    "git config --list",
  ];
</script>

<section
  class="flex flex-col flex-1 min-h-0 rounded-lg border overflow-hidden"
  style="background: var(--surface-panel); border-color: var(--border-hairline);"
  aria-label="Incident Comms and Objectives"
>
  <div
    class="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
    style="background: var(--surface-elevated); border-color: var(--border-hairline);"
  >
    <div class="min-w-0">
      {#if sandbox}
        <div class="font-mono text-[10px] uppercase tracking-widest" style="color: var(--accent-cyan);">
          Free-Play Sandbox Lab
        </div>
        <h2 class="text-sm font-semibold m-0 mt-0.5 truncate">{sandbox.name}</h2>
      {:else}
        <div class="font-mono text-[10px] uppercase tracking-widest" style="color: var(--accent-amber);">
          {mission.actTitle}
        </div>
        <h2 class="text-sm font-semibold m-0 mt-0.5 truncate">
          Ch. {mission.chapterNumber}: {mission.title}
        </h2>
      {/if}
    </div>

    {#if validation?.complete}
      <Button
        class="tactile-btn font-mono text-[11px] font-semibold px-2 py-1 rounded cursor-pointer shrink-0"
        style="background: var(--accent-signal); color: #0d1016;"
        onclick={() => onOpenVictory?.()}
      >
        RESOLVED
      </Button>
    {/if}
  </div>

  <div class="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-xs leading-relaxed">
    {#if sandbox}
      <p class="m-0" style="color: var(--text-secondary);">{sandbox.description}</p>
      <div class="space-y-1.5">
        <div class="font-mono text-[11px] uppercase tracking-wider" style="color: var(--text-muted);">
          Quick Flag Experiments
        </div>
        <div class="flex flex-wrap gap-1.5">
          {#each sandboxSnippets as snippet (snippet)}
            <button
              type="button"
              class="tactile-btn px-2 py-1 rounded border font-mono text-[11px] cursor-pointer"
              style="background: var(--surface-desk); border-color: var(--border-strong); color: var(--accent-cyan);"
              onclick={() => onRunSample?.(snippet)}
            >
              $ {snippet}
            </button>
          {/each}
        </div>
      </div>
    {:else}
      <div class="flex flex-wrap gap-1 font-mono text-[10px]">
        {#each mission.featuredCommands as cmd (cmd)}
          <span
            class="px-1.5 py-0.5 rounded border"
            style="background: var(--surface-desk); border-color: var(--border-hairline); color: var(--accent-signal);"
          >
            git {cmd}
          </span>
        {/each}
        {#each mission.featuredFlags as flag (flag)}
          <span
            class="px-1.5 py-0.5 rounded border"
            style="background: var(--surface-desk); border-color: var(--border-hairline); color: var(--accent-cyan);"
          >
            {flag}
          </span>
        {/each}
      </div>

      <div class="space-y-2">
        {#each mission.comms as msg, idx (`${mission.id}-${msg.speaker}-${idx}`)}
          <article
            class="rounded border p-2.5 space-y-1 border-l-2"
            style="background: var(--surface-desk); border-color: var(--border-hairline); border-left-color: {speakerAccent(msg.speaker)};"
          >
            <div class="flex items-center justify-between gap-2 font-mono text-[11px]">
              <span class="inline-flex items-center gap-1.5 font-semibold" style="color: {speakerAccent(msg.speaker)};">
                <span
                  class="inline-flex items-center justify-center w-5 h-5 rounded text-[10px] font-bold"
                  style="background: var(--surface-elevated); color: {speakerAccent(msg.speaker)};"
                >
                  {speakerTag(msg.speaker)}
                </span>
                {msg.name}
              </span>
              <span style="color: var(--text-muted);">{msg.role} - {msg.timestamp}</span>
            </div>
            <p class="m-0" style="color: var(--text-secondary);">{msg.text}</p>
          </article>
        {/each}
      </div>

      {#if validation}
        <div class="space-y-1.5 pt-1">
          <div class="font-mono text-[11px] uppercase tracking-wider" style="color: var(--text-muted);">
            Objectives ({validation.objectives.filter((o) => o.passed).length}/{validation.objectives.length})
          </div>
          {#each validation.objectives as obj (obj.id)}
            <div
              class="flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs"
              style="background: var(--surface-desk); border-color: {obj.passed ? 'var(--accent-signal)' : 'var(--border-hairline)'};"
            >
              <span
                class="font-mono font-bold shrink-0"
                style="color: {obj.passed ? 'var(--accent-signal)' : 'var(--text-muted)'};"
              >
                {obj.passed ? "[OK]" : "[  ]"}
              </span>
              <span style="color: {obj.passed ? 'var(--text-primary)' : 'var(--text-secondary)'};">
                {obj.label}
              </span>
            </div>
          {/each}
        </div>
      {/if}

      <div class="pt-1">
        <div class="font-mono text-[11px] uppercase tracking-wider mb-1.5" style="color: var(--text-muted);">
          Progressive Hints (Maren's Notes)
        </div>
        <Accordion bind:value={openHints} multiple class="space-y-1.5">
          <AccordionItem
            value="nudge"
            class="rounded border overflow-hidden"
            style="background: var(--surface-desk); border-color: var(--border-hairline);"
          >
            <AccordionHeader class="m-0">
              <AccordionTrigger
                class="w-full text-left px-2.5 py-1.5 font-mono text-[11px] flex items-center justify-between cursor-pointer"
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
                class="w-full text-left px-2.5 py-1.5 font-mono text-[11px] flex items-center justify-between cursor-pointer"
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
                class="w-full text-left px-2.5 py-1.5 font-mono text-[11px] flex items-center justify-between cursor-pointer"
                style="color: var(--accent-signal);"
              >
                <span>Hint 3: Example Workflow</span>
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
</section>
