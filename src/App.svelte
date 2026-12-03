<script lang="ts">
  import { tick } from "svelte";
  import { playSfx } from "./audio/sfx";
  import {
    ALL_MISSIONS,
    calculateParRating,
    getMissionById,
    type MissionDefinition,
    SANDBOX_PRESETS,
    type SandboxPreset,
  } from "./campaign";
  import {
    loadCampaignProgress,
    mergeChapterRecord,
    saveCampaignProgress,
  } from "./campaign/progress";
  import ChapterDrawer, { type ChapterRecord } from "./components/ChapterDrawer.svelte";
  import ConflictResolverDialog from "./components/ConflictResolverDialog.svelte";
  import FieldManualDialog from "./components/FieldManualDialog.svelte";
  import PatchStagerDialog from "./components/PatchStagerDialog.svelte";
  import RebaseEditorDialog from "./components/RebaseEditorDialog.svelte";
  import type { TerminalEntry } from "./components/TerminalConsole.svelte";
  import VictoryDialog from "./components/VictoryDialog.svelte";
  import CharacterSilhouette from "./components/vn/CharacterSilhouette.svelte";
  import ChoiceOverlay from "./components/vn/ChoiceOverlay.svelte";
  import DialogueBox from "./components/vn/DialogueBox.svelte";
  import DialogueHistoryDialog, {
    type DialogueLogEntry,
  } from "./components/vn/DialogueHistoryDialog.svelte";
  import EndingScreen from "./components/vn/EndingScreen.svelte";
  import SceneBackdrop from "./components/vn/SceneBackdrop.svelte";
  import SettingsDialog from "./components/vn/SettingsDialog.svelte";
  import StartScreen from "./components/vn/StartScreen.svelte";
  import TerminalOverlay from "./components/vn/TerminalOverlay.svelte";
  import {
    applyConflictResolution,
    applyInteractiveRebasePlan,
    applyPatchHunkSelection,
    executeCommand,
  } from "./engine/executor";
  import { getActiveWorktree, getConflictedPaths } from "./engine/repo-helpers";
  import type { DiffHunk, RebaseTodoItem, RepoState } from "./engine/types";
  import { safeReadStorage, safeWriteStorage } from "./security/safe-storage";
  import {
    ALL_VN_SCRIPTS,
    applyStatDelta,
    type BackdropId,
    type ChapterVnScript,
    computeCampaignEnding,
    DEFAULT_PLAYER_STATS,
    getVnScriptByMissionId,
    type MoodId,
    type PlayerStats,
    type StageCharacter,
    type VnChoiceOption,
    type VnStep,
  } from "./vn";

  type ThemeMode = "war-room" | "blueprint";
  type GameScreen = "title" | "vn-intro" | "vn-terminal" | "vn-outro" | "ending" | "sandbox";

  const THEME_STORAGE_KEY = "heavig.providence.theme";
  const AUDIO_STORAGE_KEY = "heavig.providence.audio";
  const CRT_STORAGE_KEY = "heavig.providence.crt";
  const INSTANT_TEXT_STORAGE_KEY = "heavig.providence.instantText";

  function isThemeMode(value: unknown): value is ThemeMode {
    return value === "war-room" || value === "blueprint";
  }

  function isBoolean(value: unknown): value is boolean {
    return typeof value === "boolean";
  }

  const firstMission: MissionDefinition = ALL_MISSIONS[0] as MissionDefinition;
  const firstSandbox: SandboxPreset = SANDBOX_PRESETS[0] as SandboxPreset;
  const firstVnScript: ChapterVnScript = ALL_VN_SCRIPTS[0] as ChapterVnScript;
  const savedProgress = loadCampaignProgress(firstMission.id);
  const initialMission = getMissionById(savedProgress.activeMissionId) ?? firstMission;

  let screen = $state<GameScreen>("title");
  let blueprintEnabled = $state(
    safeReadStorage(THEME_STORAGE_KEY, isThemeMode, "war-room") === "blueprint",
  );
  let audioEnabled = $state(safeReadStorage(AUDIO_STORAGE_KEY, isBoolean, true));
  let crtEnabled = $state(safeReadStorage(CRT_STORAGE_KEY, isBoolean, true));
  let instantText = $state(safeReadStorage(INSTANT_TEXT_STORAGE_KEY, isBoolean, false));
  let autoAdvance = $state(false);

  let unlockAll = $state(savedProgress.unlockAll);
  let completed = $state<Record<string, ChapterRecord>>(savedProgress.completed);
  let stats = $state<PlayerStats>(savedProgress.stats ?? { ...DEFAULT_PLAYER_STATS });

  let activeMissionId = $state(initialMission.id);
  let activeSandbox = $state<SandboxPreset | null>(null);
  let repo = $state.raw<RepoState>(initialMission.setup());
  let undoStack = $state.raw<RepoState[]>([]);
  let terminalEntries = $state<TerminalEntry[]>([]);
  let commandHistory = $state<string[]>([]);
  let entryCounter = $state(0);

  let stepQueue = $state<VnStep[]>([]);
  let stepIndex = $state(0);
  let dialogueLog = $state<DialogueLogEntry[]>([]);
  let logCounter = $state(0);
  let activeBackdrop = $state<BackdropId>("sub-basement");
  let activeMood = $state<MoodId>("normal");
  let activeStage = $state<StageCharacter[]>([]);

  let chaptersOpen = $state(false);
  let manualOpen = $state(false);
  let settingsOpen = $state(false);
  let historyOpen = $state(false);

  let patchOpen = $state(false);
  let patchPath = $state("");
  let patchHunks = $state<DiffHunk[]>([]);

  let conflictOpen = $state(false);
  let conflictPaths = $state<string[]>([]);

  let rebaseOpen = $state(false);
  let rebaseBase = $state("");
  let rebaseItems = $state<RebaseTodoItem[]>([]);
  let rebaseAutosquash = $state(false);

  let victoryOpen = $state(false);
  let celebratedMissionRun = $state(false);
  let terminalOverlayRef: TerminalOverlay | undefined = $state();

  const activeTheme = $derived<ThemeMode>(blueprintEnabled ? "blueprint" : "war-room");
  const currentMission = $derived(
    ALL_MISSIONS.find((m) => m.id === activeMissionId) ?? firstMission,
  );
  const currentVnScript = $derived(getVnScriptByMissionId(currentMission.id) ?? firstVnScript);
  const nextMission = $derived(
    ALL_MISSIONS.find((m) => m.chapterNumber === currentMission.chapterNumber + 1) ?? null,
  );
  const validation = $derived(
    activeSandbox ? null : currentMission.validate(repo, commandHistory),
  );
  const currentStep = $derived<VnStep | undefined>(stepQueue[stepIndex]);
  const completedCount = $derived(Object.keys(completed).length);
  const totalStars = $derived(
    Object.values(completed).reduce((sum, rec) => sum + rec.stars, 0),
  );
  const hasSave = $derived(completedCount > 0 || activeMissionId !== firstMission.id);
  const campaignEnding = $derived(computeCampaignEnding(stats));

  $effect(() => {
    document.documentElement.dataset.theme = activeTheme;
    safeWriteStorage(THEME_STORAGE_KEY, activeTheme);
  });

  $effect(() => {
    safeWriteStorage(AUDIO_STORAGE_KEY, audioEnabled);
  });

  $effect(() => {
    safeWriteStorage(CRT_STORAGE_KEY, crtEnabled);
  });

  $effect(() => {
    safeWriteStorage(INSTANT_TEXT_STORAGE_KEY, instantText);
  });

  $effect(() => {
    saveCampaignProgress({
      activeMissionId,
      unlockAll,
      completed,
      stats,
    });
  });

  function appendLog(speaker: string, text: string, role?: string, isChoice?: boolean) {
    logCounter += 1;
    dialogueLog = [
      ...dialogueLog,
      {
        id: logCounter,
        speaker,
        text,
        ...(role ? { role } : {}),
        ...(isChoice ? { isChoice } : {}),
      },
    ];
  }

  function applyStageForStep(step: VnStep | undefined) {
    if (!step) return;
    if (step.backdrop) activeBackdrop = step.backdrop;
    if (step.mood) activeMood = step.mood;
    if (step.stage) activeStage = step.stage;
    if (step.kind === "dialogue") {
      appendLog(step.speaker, step.text, step.role);
      if (step.sfx === "alert") {
        playSfx("conflict", audioEnabled);
      } else if (step.sfx === "glitch") {
        playSfx("error", audioEnabled);
      } else {
        playSfx("step", audioEnabled);
      }
    }
  }

  function startChapter(mission: MissionDefinition) {
    const script = getVnScriptByMissionId(mission.id) ?? firstVnScript;
    activeSandbox = null;
    activeMissionId = mission.id;
    repo = mission.setup();
    undoStack = [];
    terminalEntries = [];
    commandHistory = [];
    patchOpen = false;
    conflictOpen = false;
    rebaseOpen = false;
    victoryOpen = false;
    celebratedMissionRun = false;
    autoAdvance = false;

    dialogueLog = [];
    activeBackdrop = script.initialBackdrop;
    activeMood = script.initialMood;
    activeStage = script.initialStage;
    stepQueue = [...script.intro];
    stepIndex = 0;
    screen = "vn-intro";
    applyStageForStep(stepQueue[0]);
  }

  function handleNewGame() {
    stats = { ...DEFAULT_PLAYER_STATS };
    startChapter(firstMission);
  }

  function handleContinue() {
    startChapter(currentMission);
  }

  function enterTerminalPhase() {
    const term = currentVnScript.terminal;
    if (term.backdrop) activeBackdrop = term.backdrop;
    if (term.mood) activeMood = term.mood;
    if (term.stage) activeStage = term.stage;
    autoAdvance = false;
    screen = "vn-terminal";
    void tick().then(() => {
      terminalOverlayRef?.focusTerminal();
    });
  }

  function startOutroPhase() {
    const script = currentVnScript;
    autoAdvance = false;
    stepQueue = [...script.outro];
    stepIndex = 0;
    screen = "vn-outro";
    applyStageForStep(stepQueue[0]);
  }

  function loadSandbox(preset: SandboxPreset) {
    activeSandbox = preset;
    repo = preset.setup();
    undoStack = [];
    terminalEntries = [];
    commandHistory = [];
    patchOpen = false;
    conflictOpen = false;
    rebaseOpen = false;
    victoryOpen = false;
    celebratedMissionRun = false;
    activeBackdrop = "sub-basement";
    activeMood = "normal";
    activeStage = [{ id: "maren", position: "left", pose: "calm" }];
    screen = "sandbox";
    void tick().then(() => {
      terminalOverlayRef?.focusTerminal();
    });
  }

  function handleNextStep() {
    if (stepIndex + 1 < stepQueue.length) {
      stepIndex += 1;
      applyStageForStep(stepQueue[stepIndex]);
      return;
    }
    if (screen === "vn-intro") {
      enterTerminalPhase();
    } else if (screen === "vn-outro") {
      victoryOpen = true;
    }
  }

  function handleSelectChoice(option: VnChoiceOption) {
    stats = applyStatDelta(stats, option.effects);
    appendLog("Intern (You)", option.label, undefined, true);
    playSfx("step", audioEnabled);

    const before = stepQueue.slice(0, stepIndex + 1);
    const after = stepQueue.slice(stepIndex + 1);
    stepQueue = [...before, ...option.reply, ...after];
    stepIndex += 1;
    applyStageForStep(stepQueue[stepIndex]);
  }

  function checkVictoryAfterMutation() {
    if (activeSandbox || celebratedMissionRun) return;
    const status = currentMission.validate(repo, commandHistory);
    if (!status.complete) return;
    celebratedMissionRun = true;
    const rating = calculateParRating(Math.max(1, commandHistory.length), currentMission.par);
    completed = {
      ...completed,
      [currentMission.id]: mergeChapterRecord(
        completed[currentMission.id],
        rating.stars,
        Math.max(1, commandHistory.length),
      ),
    };
    playSfx("victory", audioEnabled);
    startOutroPhase();
  }

  function currentPrompt(): string {
    const wt = getActiveWorktree(repo);
    const branchLabel = wt.head.type === "branch" ? wt.head.name : `detached:${wt.head.commit}`;
    const wtShort = wt.path.split("/").pop() ?? "providence-365";
    return `intern@${wtShort} (${branchLabel})$`;
  }

  function pushTerminalEntry(
    prompt: string,
    command: string,
    lines: TerminalEntry["lines"],
    coachTip?: string,
  ) {
    entryCounter += 1;
    terminalEntries = [
      ...terminalEntries,
      {
        id: entryCounter,
        prompt,
        command,
        lines,
        ...(coachTip ? { coachTip } : {}),
      },
    ];
  }

  function handleExecute(command: string) {
    const prompt = currentPrompt();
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
    pushTerminalEntry(prompt, command, result.lines, result.coachTip);

    if (result.uiAction?.type === "open-patch-stager") {
      patchPath = result.uiAction.path;
      patchHunks = result.uiAction.hunks;
      patchOpen = true;
    } else if (result.uiAction?.type === "open-conflict-resolver") {
      conflictPaths = result.uiAction.paths;
      conflictOpen = true;
    } else if (result.uiAction?.type === "open-rebase-editor") {
      rebaseBase = result.uiAction.base;
      rebaseItems = result.uiAction.items;
      rebaseAutosquash = result.uiAction.autosquash;
      rebaseOpen = true;
    }

    if (result.exitCode !== 0) {
      playSfx(
        result.events.some((e) => e.type === "conflict-triggered") ? "conflict" : "error",
        audioEnabled,
      );
    } else if (result.events.some((e) => e.type === "commit-created")) {
      playSfx("commit", audioEnabled);
    } else {
      playSfx("step", audioEnabled);
    }

    checkVictoryAfterMutation();
  }

  function handlePatchApply(selectedIds: string[]) {
    const prompt = currentPrompt();
    const res = applyPatchHunkSelection(repo, patchPath, selectedIds);
    undoStack = [...undoStack, repo];
    repo = res.nextState;
    pushTerminalEntry(prompt, `[patch-stage ${patchPath}]`, res.lines);
    playSfx("step", audioEnabled);
    checkVictoryAfterMutation();
    terminalOverlayRef?.focusTerminal();
  }

  function handleConflictResolve(path: string, content: string) {
    const prompt = currentPrompt();
    const res = applyConflictResolution(repo, path, content);
    undoStack = [...undoStack, repo];
    repo = res.nextState;
    pushTerminalEntry(prompt, `[resolve ${path}]`, res.lines);
    playSfx("step", audioEnabled);
    checkVictoryAfterMutation();
    terminalOverlayRef?.focusTerminal();
  }

  function handleOpenConflicts(specificPath?: string) {
    const paths = specificPath ? [specificPath] : getConflictedPaths(repo);
    if (paths.length === 0) return;
    conflictPaths = paths;
    conflictOpen = true;
  }

  function handleRebaseApply(items: RebaseTodoItem[]) {
    const prompt = currentPrompt();
    const res = applyInteractiveRebasePlan(repo, items);
    undoStack = [...undoStack, repo];
    repo = res.nextState;
    pushTerminalEntry(prompt, "[interactive-rebase execute]", res.lines, res.coachTip);
    if (res.uiAction?.type === "open-conflict-resolver") {
      conflictPaths = res.uiAction.paths;
      conflictOpen = true;
      playSfx("conflict", audioEnabled);
    } else {
      playSfx(res.exitCode === 0 ? "commit" : "error", audioEnabled);
    }
    checkVictoryAfterMutation();
    terminalOverlayRef?.focusTerminal();
  }

  function handleRebaseAbort() {
    if (repo.operation.type === "interactive-rebase-plan") {
      handleExecute("git rebase --abort");
    }
    rebaseOpen = false;
  }

  function handleUndo() {
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    repo = previous;
    undoStack = undoStack.slice(0, -1);
    commandHistory = commandHistory.slice(0, -1);
  }

  function handleResetTerminal() {
    if (activeSandbox) {
      loadSandbox(activeSandbox);
      return;
    }
    repo = currentMission.setup();
    undoStack = [];
    terminalEntries = [];
    commandHistory = [];
    patchOpen = false;
    conflictOpen = false;
    rebaseOpen = false;
    victoryOpen = false;
    celebratedMissionRun = false;
  }

  function handleGlobalKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (
      (screen === "vn-terminal" || screen === "sandbox") &&
      event.key === "/" &&
      target?.tagName !== "INPUT" &&
      target?.tagName !== "TEXTAREA" &&
      target?.tagName !== "SELECT"
    ) {
      event.preventDefault();
      terminalOverlayRef?.focusTerminal();
    }
  }
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div class="relative h-screen w-screen overflow-hidden" style="background: #070b11;">
  {#if screen === "title"}
    <StartScreen
      {hasSave}
      continueMission={currentMission}
      {completedCount}
      totalMissions={ALL_MISSIONS.length}
      {totalStars}
      onNewGame={handleNewGame}
      onContinue={handleContinue}
      onOpenChapters={() => (chaptersOpen = true)}
      onOpenSandbox={() => loadSandbox(firstSandbox)}
      onOpenManual={() => (manualOpen = true)}
      onOpenSettings={() => (settingsOpen = true)}
    />
  {:else if screen === "ending"}
    <EndingScreen
      ending={campaignEnding}
      {stats}
      {totalStars}
      maxStars={ALL_MISSIONS.length * 3}
      onPlayAgain={handleNewGame}
      onReturnTitle={() => (screen = "title")}
    />
  {:else}
    <main class="relative h-screen w-screen overflow-hidden flex flex-col justify-end">
      <SceneBackdrop
        backdrop={activeBackdrop}
        mood={activeMood}
        dimmed={screen === "vn-terminal" || screen === "sandbox"}
      />

      {#each activeStage as character (`${character.id}-${character.position}`)}
        <CharacterSilhouette
          {character}
          dimmed={screen === "vn-terminal" || screen === "sandbox"}
        />
      {/each}

      {#if screen === "vn-intro" || screen === "vn-outro"}
        <div
          class="absolute top-3 right-4 z-20 flex items-center gap-2 font-mono text-[11px]"
        >
          <span
            class="px-2.5 py-1 rounded border backdrop-blur-sm"
            style="background: rgba(10, 14, 22, 0.78); border-color: rgba(245, 185, 66, 0.45); color: #fde68a;"
          >
            ACT {currentMission.act} // CH {currentMission.chapterNumber}: {currentMission.title}
          </span>
        </div>

        {#if currentStep?.kind === "choice"}
          <ChoiceOverlay step={currentStep} onSelect={handleSelectChoice} />
          <div class="relative z-20 w-full max-w-5xl mx-auto px-3 sm:px-6 pb-4">
            <div
              class="rounded-xl border px-5 py-4 backdrop-blur-md shadow-xl"
              style="background: rgba(10, 15, 24, 0.9); border-color: rgba(245, 185, 66, 0.45); color: #f8fafc;"
            >
              <p class="m-0 text-sm sm:text-base font-medium leading-relaxed">
                {currentStep.prompt}
              </p>
              <p class="m-0 mt-1.5 font-mono text-[11px]" style="color: #94a3b8;">
                Click a choice above or press keys 1-{currentStep.options.length}
              </p>
            </div>
          </div>
        {:else if currentStep?.kind === "dialogue"}
          <DialogueBox
            step={currentStep}
            chapterLabel="Ch {currentMission.chapterNumber}: {currentMission.title}"
            phaseLabel={screen === "vn-outro" ? "Aftermath" : `Act ${currentMission.act}`}
            {stats}
            {autoAdvance}
            {instantText}
            canSkipToTerminal={screen === "vn-intro"}
            onNext={handleNextStep}
            onOpenHistory={() => (historyOpen = true)}
            onToggleAuto={() => (autoAdvance = !autoAdvance)}
            onSkipToTerminal={enterTerminalPhase}
            onOpenManual={() => (manualOpen = true)}
            onOpenChapters={() => (chaptersOpen = true)}
            onOpenSettings={() => (settingsOpen = true)}
            onReturnTitle={() => (screen = "title")}
          />
        {/if}
      {:else if screen === "vn-terminal" || screen === "sandbox"}
        <TerminalOverlay
          bind:this={terminalOverlayRef}
          mission={currentMission}
          terminalStep={currentVnScript.terminal}
          sandbox={activeSandbox}
          {repo}
          {validation}
          entries={terminalEntries}
          {commandHistory}
          canUndo={undoStack.length > 0}
          onExecute={handleExecute}
          onClear={() => (terminalEntries = [])}
          onUndo={handleUndo}
          onReset={handleResetTerminal}
          onOpenConflicts={handleOpenConflicts}
          onOpenManual={() => (manualOpen = true)}
          onOpenChapters={() => (chaptersOpen = true)}
          onOpenSettings={() => (settingsOpen = true)}
          onReplayScene={() => startChapter(currentMission)}
          onReturnTitle={() => (screen = "title")}
        />
      {/if}
    </main>
  {/if}

  {#if crtEnabled}
    <div class="crt-overlay" aria-hidden="true"></div>
  {/if}

  <ChapterDrawer
    bind:open={chaptersOpen}
    hideTrigger={true}
    {activeMissionId}
    activeSandboxId={activeSandbox?.id ?? null}
    {completed}
    bind:unlockAll
    onSelectMission={startChapter}
    onSelectSandbox={loadSandbox}
  />

  <FieldManualDialog bind:open={manualOpen} hideTrigger={true} />

  <DialogueHistoryDialog bind:open={historyOpen} entries={dialogueLog} />

  <SettingsDialog
    bind:open={settingsOpen}
    bind:audioEnabled
    bind:crtEnabled
    bind:instantText
    bind:blueprintEnabled
  />

  <PatchStagerDialog
    bind:open={patchOpen}
    path={patchPath}
    hunks={patchHunks}
    onApply={handlePatchApply}
    onClose={() => (patchOpen = false)}
  />

  <ConflictResolverDialog
    bind:open={conflictOpen}
    {repo}
    paths={conflictPaths}
    onResolve={handleConflictResolve}
    onClose={() => (conflictOpen = false)}
  />

  <RebaseEditorDialog
    bind:open={rebaseOpen}
    base={rebaseBase}
    items={rebaseItems}
    autosquash={rebaseAutosquash}
    onApply={handleRebaseApply}
    onAbort={handleRebaseAbort}
  />

  <VictoryDialog
    bind:open={victoryOpen}
    mission={currentMission}
    commandCount={Math.max(1, commandHistory.length)}
    hasNext={nextMission !== null}
    {completedCount}
    totalMissions={ALL_MISSIONS.length}
    onReplay={() => startChapter(currentMission)}
    onNext={() => {
      if (nextMission) startChapter(nextMission);
    }}
    onFinishCampaign={() => {
      screen = "ending";
    }}
  />
</div>
