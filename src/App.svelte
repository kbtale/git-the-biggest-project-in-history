<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import { Field, FieldLabel } from "@ui-sdk/svelte/field";
  import { Switch, SwitchThumb } from "@ui-sdk/svelte/switch";
  import { playSfx } from "./audio/sfx";
  import { ALL_MISSIONS, type MissionDefinition } from "./campaign";
  import DagVisualizer from "./components/DagVisualizer.svelte";
  import TerminalConsole, { type TerminalEntry } from "./components/TerminalConsole.svelte";
  import WorkspaceInspector from "./components/WorkspaceInspector.svelte";
  import { executeCommand } from "./engine/executor";
  import { getActiveWorktree } from "./engine/repo-helpers";
  import type { RepoState } from "./engine/types";
  import { safeReadStorage, safeWriteStorage } from "./security/safe-storage";

  type ThemeMode = "war-room" | "blueprint";

  const THEME_STORAGE_KEY = "heavig.providence.theme";

  function isThemeMode(value: unknown): value is ThemeMode {
    return value === "war-room" || value === "blueprint";
  }

  const firstMission: MissionDefinition = ALL_MISSIONS[0] as MissionDefinition;

  let blueprintEnabled = $state(
    safeReadStorage(THEME_STORAGE_KEY, isThemeMode, "war-room") === "blueprint",
  );
  let activeMissionId = $state(firstMission.id);
  let repo = $state<RepoState>(firstMission.setup());
  let undoStack = $state<RepoState[]>([]);
  let terminalEntries = $state<TerminalEntry[]>([]);
  let commandHistory = $state<string[]>([]);
  let entryCounter = $state(0);
  let mobilePane = $state<"console" | "briefing">("console");
  let terminalRef: TerminalConsole | undefined = $state();

  const activeTheme = $derived<ThemeMode>(blueprintEnabled ? "blueprint" : "war-room");
  const currentMission = $derived(
    ALL_MISSIONS.find((m) => m.id === activeMissionId) ?? firstMission,
  );
  const validation = $derived(currentMission.validate(repo, commandHistory));

  $effect(() => {
    document.documentElement.dataset.theme = activeTheme;
    safeWriteStorage(THEME_STORAGE_KEY, activeTheme);
  });

  function loadMission(mission: MissionDefinition) {
    activeMissionId = mission.id;
    repo = mission.setup();
    undoStack = [];
    terminalEntries = [];
    commandHistory = [];
  }

  function handleExecute(command: string) {
    const wt = getActiveWorktree(repo);
    const branchLabel =
      wt.head.type === "branch" ? wt.head.name : `detached:${wt.head.commit}`;
    const wtShort = wt.path.split("/").pop() ?? "providence-365";
    const prompt = `intern@${wtShort} (${branchLabel})$`;

    const result = executeCommand(repo, command);

    if (result.uiAction?.type === "clear-terminal") {
      terminalEntries = [];
      return;
    }

    if (result.nextState !== repo) {
      undoStack = [...undoStack, repo];
      repo = result.nextState;
    }

    commandHistory = [...commandHistory, command];
    entryCounter += 1;
    terminalEntries = [
      ...terminalEntries,
      {
        id: entryCounter,
        prompt,
        command,
        lines: result.lines,
        ...(result.coachTip ? { coachTip: result.coachTip } : {}),
      },
    ];

    if (result.exitCode !== 0) {
      playSfx(
        result.events.some((e) => e.type === "conflict-triggered") ? "conflict" : "error",
        true,
      );
    } else if (result.events.some((e) => e.type === "commit-created")) {
      playSfx("commit", true);
    } else {
      playSfx("step", true);
    }
  }

  function handleUndo() {
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    repo = previous;
    undoStack = undoStack.slice(0, -1);
    commandHistory = commandHistory.slice(0, -1);
  }

  function handleReset() {
    loadMission(currentMission);
  }

  function handleGlobalKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (
      event.key === "/" &&
      target?.tagName !== "INPUT" &&
      target?.tagName !== "TEXTAREA"
    ) {
      event.preventDefault();
      terminalRef?.focusInput();
    }
  }
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div
  class="h-screen flex flex-col overflow-hidden"
  style="background: var(--surface-desk); color: var(--text-primary);"
>
  <header
    class="h-12 px-3 flex items-center justify-between gap-2 border-b shrink-0"
    style="background: var(--surface-panel); border-color: var(--border-hairline);"
  >
    <div class="flex items-center gap-2.5 min-w-0">
      <span
        class="font-mono text-[11px] font-semibold uppercase tracking-widest px-2 py-0.5 rounded border shrink-0"
        style="border-color: var(--accent-amber); color: var(--accent-amber);"
      >
        HEAVIG CORP
      </span>
      <h1 class="text-sm font-semibold tracking-tight truncate m-0">
        Git: The Biggest Project in History
      </h1>
      <span
        class="hidden md:inline-flex font-mono text-[11px] px-2 py-0.5 rounded border truncate"
        style="border-color: var(--border-hairline); color: var(--accent-cyan);"
      >
        Ch. {currentMission.chapterNumber}: {currentMission.title}
      </span>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <span
        class="font-mono text-xs px-2 py-0.5 rounded border"
        style="background: var(--surface-desk); border-color: var(--border-hairline); color: var(--text-secondary);"
      >
        Cmds: {commandHistory.length} / Par {currentMission.par}
      </span>

      <Button
        disabled={undoStack.length === 0}
        class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer disabled:opacity-40"
        style="border-color: var(--border-strong); color: var(--text-primary);"
        onclick={handleUndo}
      >
        Undo
      </Button>

      <Button
        class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-primary);"
        onclick={handleReset}
      >
        Reset
      </Button>

      <Field class="hidden sm:inline-flex items-center gap-2 text-xs font-mono cursor-pointer select-none">
        <FieldLabel style="color: var(--text-secondary);">Blueprint Light</FieldLabel>
        <Switch
          bind:checked={blueprintEnabled}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent-cyan)] data-unchecked:bg-[var(--surface-elevated)]"
          style="border-color: var(--border-hairline);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--text-primary);"
          />
        </Switch>
      </Field>
    </div>
  </header>

  <div
    class="lg:hidden flex border-b text-xs font-mono shrink-0"
    style="background: var(--surface-elevated); border-color: var(--border-hairline);"
  >
    <button
      type="button"
      class="flex-1 py-2 font-semibold cursor-pointer border-b-2"
      style="border-color: {mobilePane === 'console' ? 'var(--accent-amber)' : 'transparent'}; color: {mobilePane === 'console' ? 'var(--text-primary)' : 'var(--text-muted)'};"
      onclick={() => (mobilePane = "console")}
    >
      Graph + Terminal
    </button>
    <button
      type="button"
      class="flex-1 py-2 font-semibold cursor-pointer border-b-2"
      style="border-color: {mobilePane === 'briefing' ? 'var(--accent-amber)' : 'transparent'}; color: {mobilePane === 'briefing' ? 'var(--text-primary)' : 'var(--text-muted)'};"
      onclick={() => (mobilePane = "briefing")}
    >
      Briefing + Files
    </button>
  </div>

  <main class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-2.5 overflow-hidden">
    <div
      class="lg:col-span-4 min-h-0 flex-col gap-2.5 overflow-hidden {mobilePane === 'briefing' ? 'flex' : 'hidden lg:flex'}"
    >
      <section
        class="flex flex-col flex-1 min-h-0 rounded-lg border overflow-hidden"
        style="background: var(--surface-panel); border-color: var(--border-hairline);"
        aria-label="Incident Comms and Objectives"
      >
        <div
          class="px-3 py-2 border-b shrink-0"
          style="background: var(--surface-elevated); border-color: var(--border-hairline);"
        >
          <div class="font-mono text-[10px] uppercase tracking-widest" style="color: var(--accent-amber);">
            {currentMission.actTitle}
          </div>
          <h2 class="text-sm font-semibold m-0 mt-0.5">{currentMission.title}</h2>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-xs leading-relaxed">
          {#each currentMission.comms as msg, idx (`${msg.speaker}-${idx}`)}
            <article
              class="rounded border p-2.5 space-y-1"
              style="background: var(--surface-desk); border-color: var(--border-hairline);"
            >
              <div class="flex items-center justify-between gap-2 font-mono text-[11px]">
                <span class="font-semibold" style="color: var(--accent-cyan);">{msg.name}</span>
                <span style="color: var(--text-muted);">{msg.role} - {msg.timestamp}</span>
              </div>
              <p class="m-0" style="color: var(--text-secondary);">{msg.text}</p>
            </article>
          {/each}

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
        </div>
      </section>

      <div class="h-56 lg:h-64 min-h-0 shrink-0">
        <WorkspaceInspector {repo} />
      </div>
    </div>

    <div
      class="lg:col-span-8 min-h-0 flex-col gap-2.5 overflow-hidden {mobilePane === 'console' ? 'flex' : 'hidden lg:flex'}"
    >
      <div class="flex-[56] min-h-0">
        <DagVisualizer {repo} />
      </div>
      <div class="flex-[44] min-h-0">
        <TerminalConsole
          bind:this={terminalRef}
          {repo}
          entries={terminalEntries}
          {commandHistory}
          onExecute={handleExecute}
          onClear={() => (terminalEntries = [])}
        />
      </div>
    </div>
  </main>
</div>
