<script lang="ts">
  import { onMount, tick } from "svelte";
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
  import ChoiceOverlay from "./components/vn/ChoiceOverlay.svelte";
  import DialogueBox from "./components/vn/DialogueBox.svelte";
  import DialogueHistoryDialog, {
    type DialogueLogEntry,
  } from "./components/vn/DialogueHistoryDialog.svelte";
  import EndingScreen from "./components/vn/EndingScreen.svelte";
  import GameMenuDialog from "./components/vn/GameMenuDialog.svelte";
  import PapercraftStage from "./components/vn/PapercraftStage.svelte";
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
  import { paperSheet } from "./papercraft/kit/paperkit-2d.js";
  import { playPaperClick, unlockPaperAudio } from "./papercraft/paper-audio";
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

  type ThemeMode = "paper-day" | "paper-dusk";
  type GameScreen = "title" | "vn-intro" | "vn-terminal" | "vn-outro" | "ending" | "sandbox";

  const THEME_STORAGE_KEY = "heavig.providence.paperTheme";
  const AUDIO_STORAGE_KEY = "heavig.providence.audio";
  const INSTANT_TEXT_STORAGE_KEY = "heavig.providence.instantText";

  function isThemeMode(value: unknown): value is ThemeMode {
    return value === "paper-day" || value === "paper-dusk";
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
  let duskPaperEnabled = $state(
    safeReadStorage(THEME_STORAGE_KEY, isThemeMode, "paper-day") === "paper-dusk",
  );
  let audioEnabled = $state(safeReadStorage(AUDIO_STORAGE_KEY, isBoolean, true));
  let instantText = $state(safeReadStorage(INSTANT_TEXT_STORAGE_KEY, isBoolean, false));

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
  let activeStage = $state<StageCharacter[]>([
    { id: "maren", position: "left", pose: "calm" },
    { id: "gate", position: "right", pose: "ominous" },
  ]);

  let menuOpen = $state(false);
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

  let celebratedMissionRun = $state(false);
  let terminalOverlayRef: TerminalOverlay | undefined = $state();

  const activeTheme = $derived<ThemeMode>(duskPaperEnabled ? "paper-dusk" : "paper-day");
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
  const anySubDialogOpen = $derived(
    chaptersOpen ||
      manualOpen ||
      settingsOpen ||
      historyOpen ||
      patchOpen ||
      conflictOpen ||
      rebaseOpen,
  );

  const stageBackdrop = $derived<BackdropId>(
    screen === "title"
      ? "sub-basement"
      : screen === "ending"
        ? campaignEnding.id === "vp-alignment"
          ? "boardroom"
          : "rooftop-rain"
        : activeBackdrop,
  );

  const stageMood = $derived<MoodId>(
    screen === "title"
      ? "normal"
      : screen === "ending"
        ? campaignEnding.id === "vp-alignment"
          ? "keynote-glare"
          : "noir"
        : activeMood,
  );

  const stageCharacters = $derived<StageCharacter[]>(
    screen === "title"
      ? [
          { id: "maren", position: "left", pose: "calm" },
          { id: "gate", position: "right", pose: "ominous" },
        ]
      : screen === "ending"
        ? [{ id: "maren", position: "left", pose: "calm" }]
        : activeStage,
  );

  onMount(() => {
    try {
      const sheet = paperSheet({
        size: 384,
        color: "#efe3cc",
        seed: 11,
        fibres: 0.45,
        mottle: 0.032,
        grain: 0.025,
        tooth: 0.035,
      });
      const url = sheet.toDataURL("image/png");
      if (url?.startsWith("data:image/png")) {
        document.documentElement.style.setProperty("--paper", `url(${url})`);
      }
    } catch {
      return;
    }

    const onUnlock = () => unlockPaperAudio();
    window.addEventListener("pointerdown", onUnlock, { once: true });
    window.addEventListener("keydown", onUnlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", onUnlock);
      window.removeEventListener("keydown", onUnlock);
    };
  });

  $effect(() => {
    document.documentElement.dataset.theme = activeTheme;
    safeWriteStorage(THEME_STORAGE_KEY, activeTheme);
  });

  $effect(() => {
    safeWriteStorage(AUDIO_STORAGE_KEY, audioEnabled);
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
        playPaperClick(audioEnabled, { pitch: 0.82, gain: 0.075 });
      } else {
        playPaperClick(audioEnabled, { pitch: 1.0, gain: 0.055 });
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
    menuOpen = false;
    celebratedMissionRun = false;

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
    screen = "vn-terminal";
    playPaperClick(audioEnabled, { pitch: 1.08, gain: 0.065 });
    void tick().then(() => {
      terminalOverlayRef?.focusTerminal();
    });
  }

  function startOutroPhase() {
    const script = currentVnScript;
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
    menuOpen = false;
    celebratedMissionRun = false;
    activeBackdrop = "sub-basement";
    activeMood = "normal";
    activeStage = [{ id: "maren", position: "left", pose: "calm" }];
    screen = "sandbox";
    playPaperClick(audioEnabled, { pitch: 1.06, gain: 0.06 });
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
      if (nextMission) {
        startChapter(nextMission);
      } else {
        screen = "ending";
      }
    }
  }

  function handleSelectChoice(option: VnChoiceOption) {
    stats = applyStatDelta(stats, option.effects);
    appendLog("Intern (You)", option.label, undefined, true);
    playPaperClick(audioEnabled, { pitch: 1.14, gain: 0.065 });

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
    } else {
      playPaperClick(audioEnabled, { pitch: 1.05, gain: 0.06 });
    }

    checkVictoryAfterMutation();
  }

  function handlePatchApply(selectedIds: string[]) {
    const prompt = currentPrompt();
    const res = applyPatchHunkSelection(repo, patchPath, selectedIds);
    undoStack = [...undoStack, repo];
    repo = res.nextState;
    pushTerminalEntry(prompt, `[patch-stage ${patchPath}]`, res.lines);
    playPaperClick(audioEnabled, { pitch: 1.12, gain: 0.065 });
    checkVictoryAfterMutation();
    terminalOverlayRef?.focusTerminal();
  }

  function handleConflictResolve(path: string, content: string) {
    const prompt = currentPrompt();
    const res = applyConflictResolution(repo, path, content);
    undoStack = [...undoStack, repo];
    repo = res.nextState;
    pushTerminalEntry(prompt, `[resolve ${path}]`, res.lines);
    playPaperClick(audioEnabled, { pitch: 1.12, gain: 0.065 });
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
      playPaperClick(audioEnabled, { pitch: 1.1, gain: 0.065 });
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
    celebratedMissionRun = false;
  }

  function handleGlobalKeydownCapture(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    if (screen === "title" || screen === "ending") return;
    if (
      menuOpen ||
      anySubDialogOpen ||
      document.querySelector('[role="dialog"]') ||
      document.querySelector('[aria-label="Autocomplete suggestions"]')
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    menuOpen = true;
    playPaperClick(audioEnabled, { pitch: 1.05, gain: 0.055 });
  }

  function handleGlobalKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (
      (screen === "vn-terminal" || screen === "sandbox") &&
      event.key === "/" &&
      !menuOpen &&
      !anySubDialogOpen &&
      target?.tagName !== "INPUT" &&
      target?.tagName !== "TEXTAREA" &&
      target?.tagName !== "SELECT"
    ) {
      event.preventDefault();
      terminalOverlayRef?.focusTerminal();
    }
  }
</script>

<svelte:window onkeydowncapture={handleGlobalKeydownCapture} onkeydown={handleGlobalKeydown} />

<div class="relative h-screen w-screen overflow-hidden" style="background: var(--surround);">
  <PapercraftStage
    backdrop={stageBackdrop}
    mood={stageMood}
    stage={stageCharacters}
    {audioEnabled}
    showLocation={screen !== "title" && screen !== "ending"}
  />

  {#if screen === "title"}
    <StartScreen
      {hasSave}
      continueMission={currentMission}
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
      {#if screen === "vn-intro" || screen === "vn-outro"}
        <div class="absolute top-3 right-4 z-20 flex items-center gap-2 text-xs">
          <span class="paper-tag px-3 py-1 font-semibold">
            Act {currentMission.act}, Ch. {currentMission.chapterNumber}: {currentMission.title}
          </span>
          <button
            type="button"
            class="paper-btn px-2.5 py-1 text-[11px]"
            aria-label="Open Menu (Esc)"
            onclick={() => {
              menuOpen = true;
              playPaperClick(audioEnabled, { pitch: 1.05, gain: 0.055 });
            }}
          >
            Menu
          </button>
        </div>

        {#if currentStep?.kind === "choice"}
          <ChoiceOverlay step={currentStep} onSelect={handleSelectChoice} />
          <div class="relative z-20 w-full max-w-4xl mx-auto px-3 sm:px-6 pb-4">
            <div class="paper-panel px-5 py-4">
              <p class="m-0 text-sm sm:text-base font-medium leading-relaxed">
                {currentStep.prompt}
              </p>
              <p class="m-0 mt-1.5 text-xs italic" style="color: var(--ink-muted);">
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
            {instantText}
            onNext={handleNextStep}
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
          onOpenMenu={() => {
            menuOpen = true;
            playPaperClick(audioEnabled, { pitch: 1.05, gain: 0.055 });
          }}
        />
      {/if}
    </main>
  {/if}

  <GameMenuDialog
    bind:open={menuOpen}
    canOpenHistory={dialogueLog.length > 0 && screen !== "sandbox"}
    onOpenHistory={() => (historyOpen = true)}
    onOpenChapters={() => (chaptersOpen = true)}
    onOpenManual={() => (manualOpen = true)}
    onOpenSettings={() => (settingsOpen = true)}
    onReturnTitle={() => (screen = "title")}
  />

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
    bind:instantText
    bind:duskPaperEnabled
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
</div>
