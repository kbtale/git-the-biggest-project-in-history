<script lang="ts">
  import { onMount, tick } from "svelte";
  import { playPaperClick, playStampThud, playToneEffect, unlockAudio } from "./audio/sound";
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
  import ExploreOverlay, { type InspectNote } from "./components/vn/ExploreOverlay.svelte";
  import GameMenuDialog from "./components/vn/GameMenuDialog.svelte";
  import PapercraftStage from "./components/vn/PapercraftStage.svelte";
  import SettingsDialog from "./components/vn/SettingsDialog.svelte";
  import StartScreen from "./components/vn/StartScreen.svelte";
  import StoryTimelineDialog from "./components/vn/StoryTimelineDialog.svelte";
  import TerminalOverlay from "./components/vn/TerminalOverlay.svelte";
  import {
    detectGitDisaster,
    type GitDisasterAlert,
    isDisasterResolved,
  } from "./engine/disaster-detector";
  import {
    applyConflictResolution,
    applyInteractiveRebasePlan,
    applyPatchHunkSelection,
    executeCommand,
  } from "./engine/executor";
  import { getActiveWorktree, getConflictedPaths, hasConflicts } from "./engine/repo-helpers";
  import type { DiffHunk, RebaseTodoItem, RepoState, UiAction } from "./engine/types";
  import type { ProjectedCallout, UiFramingMode } from "./papercraft/diorama-engine";
  import {
    type DioramaGitFxEvent,
    type DioramaGitFxKind,
    deriveDioramaGitFx,
  } from "./papercraft/git-fx";
  import { paperSheet } from "./papercraft/kit/paperkit-2d.js";
  import { getQuestHotspots, type RoomHotspot } from "./papercraft/room-layouts";
  import { safeReadStorage, safeWriteStorage } from "./security/safe-storage";
  import {
    ALL_VN_SCRIPTS,
    addStoryFlag,
    applyStatDelta,
    type BackdropId,
    type ChapterVnScript,
    checkoutTimelineNode,
    computeCampaignEnding,
    createEmptyTimeline,
    DEFAULT_PLAYER_STATS,
    evaluateGitStoryOutcomes,
    getVnScriptByMissionId,
    type MoodId,
    type PlayerStats,
    recordTimelineNode,
    resolveStorySteps,
    type StageCharacter,
    type StoryFlag,
    type StoryTimelineState,
    type VnChoiceOption,
    type VnStep,
  } from "./vn";

  type ThemeMode = "paper-day" | "paper-dusk";
  type GameScreen = "title" | "vn-intro" | "vn-terminal" | "vn-outro" | "ending" | "sandbox";
  type ActiveModal =
    | { kind: "none" }
    | { kind: "menu" }
    | { kind: "chapters" }
    | { kind: "timeline" }
    | { kind: "manual" }
    | { kind: "settings" }
    | { kind: "history" }
    | { kind: "patch"; path: string; hunks: DiffHunk[] }
    | { kind: "conflict"; paths: string[] }
    | { kind: "rebase"; base: string; items: RebaseTodoItem[]; autosquash: boolean };

  const THEME_KEY = "heavig.providence.paperTheme";
  const AUDIO_KEY = "heavig.providence.audio";
  const INSTANT_KEY = "heavig.providence.instantText";
  const TILES_KEY = "heavig.providence.commandTiles";
  const isTheme = (v: unknown): v is ThemeMode => v === "paper-day" || v === "paper-dusk";
  const isBool = (v: unknown): v is boolean => typeof v === "boolean";

  const firstMission = ALL_MISSIONS[0] as MissionDefinition;
  const firstSandbox = SANDBOX_PRESETS[0] as SandboxPreset;
  const firstScript = ALL_VN_SCRIPTS[0] as ChapterVnScript;
  const saved = loadCampaignProgress(firstMission.id);
  const initialMission = getMissionById(saved.activeMissionId) ?? firstMission;

  let screen = $state<GameScreen>("title");
  let modal = $state<ActiveModal>({ kind: "none" });
  let duskPaperEnabled = $state(safeReadStorage(THEME_KEY, isTheme, "paper-day") === "paper-dusk");
  let audioEnabled = $state(safeReadStorage(AUDIO_KEY, isBool, true));
  let instantText = $state(safeReadStorage(INSTANT_KEY, isBool, false));
  let tilesEnabled = $state(safeReadStorage(TILES_KEY, isBool, false));

  const SCENE_LABELS: Record<BackdropId, string> = {
    lobby: "One Heavig Way, Atrium Lobby",
    "sub-basement": "Sub-Basement B, Terminal Bay 04",
    boardroom: "Floor 42, Boardroom",
    "server-vault": "Cold Vault 07",
    "keynote-stage": "Auditorium Alpha",
    "airport-feed": "Airport Gate B14",
    "rooftop-rain": "Observation Deck, 23:19",
    "senate-chamber": "Capitol Oversight Room 216",
  };

  let unlockAll = $state(saved.unlockAll);
  let completed = $state<Record<string, ChapterRecord>>(saved.completed);
  let stats = $state<PlayerStats>(saved.stats ?? { ...DEFAULT_PLAYER_STATS });
  let storyFlags = $state<StoryFlag[]>(saved.flags ?? []);
  let timeline = $state<StoryTimelineState>(saved.timeline ?? createEmptyTimeline());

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

  let celebratedRun = $state(false);
  let terminalOverlayRef: TerminalOverlay | undefined = $state();
  let webglAvailable = $state(true);
  let exploreCollectedIds = $state<string[]>([]);
  let exploreCollectedNames = $state<string[]>([]);
  let nearbyHotspot = $state<RoomHotspot | null>(null);
  let inspectNote = $state<InspectNote | null>(null);
  let worldCallout = $state<ProjectedCallout | null>(null);
  let pickupBurst = $state<{ seq: number; x: number; z: number } | null>(null);
  let burstSeq = 0;
  let gitFx = $state<DioramaGitFxEvent | null>(null);
  let gitFxSeq = 0;
  let activeDisaster = $state<GitDisasterAlert | null>(null);

  function emitDioramaFx(kind: DioramaGitFxKind | null) {
    if (!kind) return;
    gitFxSeq += 1;
    gitFx = { seq: gitFxSeq, kind };
  }

  const activeTheme = $derived<ThemeMode>(duskPaperEnabled ? "paper-dusk" : "paper-day");
  const currentMission = $derived(ALL_MISSIONS.find((m) => m.id === activeMissionId) ?? firstMission);
  const currentScript = $derived(getVnScriptByMissionId(currentMission.id) ?? firstScript);
  const nextMission = $derived(
    ALL_MISSIONS.find((m) => m.chapterNumber === currentMission.chapterNumber + 1) ?? null,
  );
  const currentStep = $derived<VnStep | undefined>(stepQueue[stepIndex]);
  const isExploring = $derived(
    (screen === "vn-intro" || screen === "vn-outro") && currentStep?.kind === "explore",
  );
  const totalStars = $derived(Object.values(completed).reduce((s, r) => s + r.stars, 0));
  const hasSave = $derived(Object.keys(completed).length > 0 || activeMissionId !== firstMission.id);
  const campaignEnding = $derived(computeCampaignEnding(stats, storyFlags));

  const stageFraming = $derived.by((): UiFramingMode => {
    if (screen === "title" || screen === "ending") return "center";
    if (isExploring) return "explore";
    if (screen === "vn-terminal" || screen === "sandbox") return "elevated";
    if (currentStep?.kind === "choice") return "elevated";
    return "dialogue";
  });

  const stageView = $derived.by((): { backdrop: BackdropId; mood: MoodId; stage: StageCharacter[] } => {
    if (screen === "title") {
      return {
        backdrop: "sub-basement",
        mood: "normal",
        stage: [
          { id: "maren", position: "left", pose: "calm" },
          { id: "gate", position: "right", pose: "ominous" },
        ],
      };
    }
    if (screen === "ending") {
      const vp = campaignEnding.id === "vp-alignment";
      return {
        backdrop: vp ? "boardroom" : "rooftop-rain",
        mood: vp ? "keynote-glare" : "noir",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
      };
    }
    return { backdrop: activeBackdrop, mood: activeMood, stage: activeStage };
  });

  const exploreHotspots = $derived.by((): RoomHotspot[] => {
    if (!isExploring || currentStep?.kind !== "explore") return [];
    return getQuestHotspots(
      stageView.backdrop,
      stageView.stage,
      currentStep,
      new Set(exploreCollectedIds),
    );
  });

  const exploreResetKey = $derived(
    isExploring ? `${currentMission.id}:${screen}:${stepIndex}` : "",
  );

  onMount(() => {
    let paperObjectUrl: string | null = null;
    let disposed = false;

    const timer = window.setTimeout(() => {
      if (disposed) return;
      try {
        const canvas = paperSheet({
          size: 384,
          color: "#efe3cc",
          seed: 11,
          fibres: 0.45,
          mottle: 0.032,
          grain: 0.025,
          tooth: 0.035,
        });
        if (typeof canvas.toBlob === "function" && typeof URL.createObjectURL === "function") {
          canvas.toBlob((blob) => {
            if (!blob || disposed) return;
            paperObjectUrl = URL.createObjectURL(blob);
            document.documentElement.style.setProperty("--paper", `url(${paperObjectUrl})`);
          }, "image/png");
        }
      } catch {
        return;
      }
    }, 0);

    const onUnlock = () => unlockAudio();
    window.addEventListener("pointerdown", onUnlock, { once: true });
    window.addEventListener("keydown", onUnlock, { once: true });
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      if (paperObjectUrl) URL.revokeObjectURL(paperObjectUrl);
      window.removeEventListener("pointerdown", onUnlock);
      window.removeEventListener("keydown", onUnlock);
    };
  });

  $effect(() => {
    document.documentElement.dataset.theme = activeTheme;
    safeWriteStorage(THEME_KEY, activeTheme);
  });
  $effect(() => {
    safeWriteStorage(AUDIO_KEY, audioEnabled);
  });
  $effect(() => {
    safeWriteStorage(INSTANT_KEY, instantText);
  });
  $effect(() => {
    safeWriteStorage(TILES_KEY, tilesEnabled);
  });
  $effect(() => {
    saveCampaignProgress({
      activeMissionId,
      unlockAll,
      completed,
      stats,
      flags: storyFlags,
      timeline,
    });
  });

  function closeModal() {
    modal = { kind: "none" };
  }

  function appendLog(speaker: string, text: string, role?: string, isChoice?: boolean) {
    logCounter += 1;
    dialogueLog = [
      ...dialogueLog,
      { id: logCounter, speaker, text, ...(role ? { role } : {}), ...(isChoice ? { isChoice } : {}) },
    ];
  }

  function resetExploreUi() {
    exploreCollectedIds = [];
    exploreCollectedNames = [];
    nearbyHotspot = null;
    inspectNote = null;
    worldCallout = null;
  }

  function applyStageForStep(step: VnStep | undefined) {
    resetExploreUi();
    if (!step) return;
    if (step.backdrop) activeBackdrop = step.backdrop;
    if (step.mood) activeMood = step.mood;
    if (step.stage) activeStage = step.stage;
    if (step.kind === "dialogue") {
      appendLog(step.speaker, step.text, step.role);
      playPaperClick(audioEnabled, step.sfx === "alert" ? 0.82 : 1.0, step.sfx === "alert" ? 0.075 : 0.055);
    } else if (step.kind === "explore") {
      playPaperClick(audioEnabled, 1.04, 0.055);
    }
  }

  function resetWorkspace(nextRepo: RepoState) {
    repo = nextRepo;
    undoStack = [];
    terminalEntries = [];
    commandHistory = [];
    modal = { kind: "none" };
    activeDisaster = null;
    celebratedRun = false;
  }

  function startChapter(mission: MissionDefinition, recordTimeline = true) {
    const script = getVnScriptByMissionId(mission.id) ?? firstScript;
    activeSandbox = null;
    activeMissionId = mission.id;
    resetWorkspace(mission.setup());
    dialogueLog = [];
    activeBackdrop = script.initialBackdrop;
    activeMood = script.initialMood;
    activeStage = script.initialStage;
    if (recordTimeline) {
      timeline = recordTimelineNode(timeline, {
        missionId: mission.id,
        chapterNumber: mission.chapterNumber,
        label: `Ch. ${mission.chapterNumber}: ${mission.title}`,
        kind: "chapter",
        stats,
        flags: storyFlags,
      });
    }
    stepQueue = resolveStorySteps(script.intro, stats, storyFlags);
    stepIndex = 0;
    screen = "vn-intro";
    applyStageForStep(stepQueue[0]);
  }

  function handleNewGame() {
    stats = { ...DEFAULT_PLAYER_STATS };
    storyFlags = [];
    timeline = { ...timeline, headId: null };
    startChapter(firstMission);
  }

  function handleCheckoutTimelineNode(nodeId: string) {
    const res = checkoutTimelineNode(timeline, nodeId);
    if (!res) return;
    const targetMission = getMissionById(res.node.missionId) ?? firstMission;
    timeline = res.timeline;
    stats = { ...res.node.stats };
    storyFlags = [...res.node.flags];
    closeModal();
    startChapter(targetMission, false);
  }

  function handleNearbyHotspot(hotspot: RoomHotspot | null) {
    nearbyHotspot = hotspot;
    if (!hotspot) inspectNote = null;
  }

  function showHotspotNote(speaker: string, text: string, role?: string) {
    inspectNote = { speaker, text, ...(role ? { role } : {}) };
  }

  function handleInteractHotspot(hotspot: RoomHotspot) {
    const action = hotspot.action;
    if (action.kind === "deliver") {
      resetExploreUi();
      playPaperClick(audioEnabled, 1.14, 0.065);
      handleNextStep();
      return;
    }
    if (action.kind === "locked") {
      showHotspotNote(action.speaker, action.text);
      playToneEffect("error", audioEnabled);
      return;
    }
    if (action.kind === "pickup") {
      if (!exploreCollectedIds.includes(hotspot.id)) {
        exploreCollectedIds = [...exploreCollectedIds, hotspot.id];
        exploreCollectedNames = [...exploreCollectedNames, action.itemName];
        burstSeq += 1;
        pickupBurst = { seq: burstSeq, x: hotspot.x, z: hotspot.z };
      }
      if (action.setsFlag) storyFlags = addStoryFlag(storyFlags, action.setsFlag);
      appendLog(action.speaker, action.text, action.role);
      showHotspotNote(action.speaker, action.text, action.role);
      playStampThud(audioEnabled);
      playToneEffect("victory", audioEnabled);
      return;
    }
    if (action.setsFlag) storyFlags = addStoryFlag(storyFlags, action.setsFlag);
    showHotspotNote(action.speaker, action.text, action.role);
    playPaperClick(audioEnabled, 1.12, 0.06);
  }

  function enterTerminalPhase() {
    const term = currentScript.terminal;
    if (term.backdrop) activeBackdrop = term.backdrop;
    if (term.mood) activeMood = term.mood;
    if (term.stage) activeStage = term.stage;
    resetExploreUi();
    screen = "vn-terminal";
    playPaperClick(audioEnabled, 1.08, 0.065);
    void tick().then(() => terminalOverlayRef?.focusTerminal());
  }

  function loadSandbox(preset: SandboxPreset) {
    activeSandbox = preset;
    resetWorkspace(preset.setup());
    activeBackdrop = "sub-basement";
    activeMood = "normal";
    activeStage = [{ id: "maren", position: "left", pose: "calm" }];
    screen = "sandbox";
    playPaperClick(audioEnabled, 1.06, 0.06);
    void tick().then(() => terminalOverlayRef?.focusTerminal());
  }

  function handleNextStep() {
    if (stepIndex + 1 < stepQueue.length) {
      stepIndex += 1;
      applyStageForStep(stepQueue[stepIndex]);
      return;
    }
    if (screen === "vn-intro") {
      enterTerminalPhase();
      return;
    }
    if (screen === "vn-outro") {
      if (nextMission) startChapter(nextMission);
      else {
        const ending = computeCampaignEnding(stats, storyFlags);
        timeline = recordTimelineNode(timeline, {
          missionId: currentMission.id,
          chapterNumber: currentMission.chapterNumber,
          label: `Ending: ${ending.title}`,
          kind: "ending",
          stats,
          flags: storyFlags,
          endingId: ending.id,
        });
        screen = "ending";
      }
    }
  }

  function handleSelectChoice(option: VnChoiceOption) {
    stats = applyStatDelta(stats, option.effects);
    storyFlags = addStoryFlag(storyFlags, option.setsFlag);
    appendLog("Intern (You)", option.label, undefined, true);
    timeline = recordTimelineNode(timeline, {
      missionId: currentMission.id,
      chapterNumber: currentMission.chapterNumber,
      label: option.label.slice(0, 48),
      kind: "choice",
      stats,
      flags: storyFlags,
    });
    playPaperClick(audioEnabled, 1.14, 0.065);
    const replySteps = resolveStorySteps(option.reply, stats, storyFlags);
    stepQueue = [...stepQueue.slice(0, stepIndex + 1), ...replySteps, ...stepQueue.slice(stepIndex + 1)];
    stepIndex += 1;
    applyStageForStep(stepQueue[stepIndex]);
  }

  function checkVictory() {
    if (activeSandbox || celebratedRun || !currentMission.validate(repo, commandHistory)) return;
    celebratedRun = true;
    const cmds = Math.max(1, commandHistory.length);
    const rating = calculateParRating(cmds, currentMission.par);
    const outcomes = evaluateGitStoryOutcomes(currentMission.id, repo, commandHistory);
    for (const outcome of outcomes) {
      stats = applyStatDelta(stats, outcome.statDelta);
      storyFlags = addStoryFlag(storyFlags, outcome.flag);
      timeline = recordTimelineNode(timeline, {
        missionId: currentMission.id,
        chapterNumber: currentMission.chapterNumber,
        label: outcome.timelineLabel,
        kind: "git-action",
        stats,
        flags: storyFlags,
      });
    }
    completed = {
      ...completed,
      [currentMission.id]: mergeChapterRecord(completed[currentMission.id], rating.stars, cmds),
    };
    playToneEffect("victory", audioEnabled);
    stepQueue = resolveStorySteps(currentScript.outro, stats, storyFlags);
    stepIndex = 0;
    screen = "vn-outro";
    applyStageForStep(stepQueue[0]);
  }

  function currentPrompt(): string {
    const wt = getActiveWorktree(repo);
    const branch = wt.head.type === "branch" ? wt.head.name : `detached:${wt.head.commit}`;
    return `intern@${wt.path.split("/").pop() ?? "providence-365"} (${branch})$`;
  }

  function pushEntry(prompt: string, command: string, lines: TerminalEntry["lines"], coachTip?: string) {
    entryCounter += 1;
    terminalEntries = [...terminalEntries, { id: entryCounter, prompt, command, lines, ...(coachTip ? { coachTip } : {}) }];
  }

  function handleUiAction(action: UiAction | undefined) {
    if (!action) return;
    switch (action.type) {
      case "clear-terminal":
        terminalEntries = [];
        return;
      case "open-patch-stager":
        modal = { kind: "patch", path: action.path, hunks: action.hunks };
        return;
      case "open-conflict-resolver":
        modal = { kind: "conflict", paths: action.paths };
        return;
      case "open-rebase-editor":
        modal = { kind: "rebase", base: action.base, items: action.items, autosquash: action.autosquash };
        return;
    }
  }

  function handleExecute(command: string) {
    const prompt = currentPrompt();
    const res = executeCommand(repo, command);
    if (res.uiAction?.type === "clear-terminal") {
      terminalEntries = [];
      return;
    }
    const prevRepo = repo;
    const mutated = res.nextState !== repo;
    if (mutated) {
      undoStack = [...undoStack, repo];
      repo = res.nextState;
    }
    commandHistory = [...commandHistory, command];
    pushEntry(prompt, command, res.lines, res.coachTip);
    handleUiAction(res.uiAction);
    emitDioramaFx(deriveDioramaGitFx(res.events, command, res.exitCode, mutated));
    const disaster = detectGitDisaster(prevRepo, res.nextState, command, res);
    if (disaster) {
      activeDisaster = disaster;
    } else if (
      activeDisaster &&
      isDisasterResolved(activeDisaster, command, res.nextState, res.exitCode)
    ) {
      activeDisaster = null;
    }
    if (res.exitCode !== 0) {
      playToneEffect(res.events.some((e) => e.type === "conflict-triggered") ? "conflict" : "error", audioEnabled);
    } else if (mutated) {
      playStampThud(audioEnabled);
    } else {
      playPaperClick(audioEnabled, 1.05, 0.06);
    }
    checkVictory();
  }

  function commitModalMutation(label: string, res: ReturnType<typeof applyPatchHunkSelection>) {
    undoStack = [...undoStack, repo];
    repo = res.nextState;
    pushEntry(currentPrompt(), label, res.lines, res.coachTip);
    emitDioramaFx(deriveDioramaGitFx(res.events, label, res.exitCode, true));
    if (activeDisaster?.kind === "merge-conflict" && !hasConflicts(res.nextState)) {
      activeDisaster = null;
    }
    if (res.uiAction?.type === "open-conflict-resolver") {
      modal = { kind: "conflict", paths: res.uiAction.paths };
      playToneEffect("conflict", audioEnabled);
    } else {
      playPaperClick(audioEnabled, 1.12, 0.065);
    }
    checkVictory();
    terminalOverlayRef?.focusTerminal();
  }

  function handleUndo() {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    repo = prev;
    undoStack = undoStack.slice(0, -1);
    commandHistory = commandHistory.slice(0, -1);
  }

  function handleGlobalKeydownCapture(event: KeyboardEvent) {
    if (event.key !== "Escape" || screen === "title" || screen === "ending") return;
    if (modal.kind !== "none" || document.querySelector('[role="dialog"]') || document.querySelector('[aria-label="Autocomplete suggestions"]')) {
      return;
    }
    if (isExploring && inspectNote) {
      event.preventDefault();
      event.stopPropagation();
      inspectNote = null;
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    modal = { kind: "menu" };
    playPaperClick(audioEnabled, 1.05, 0.055);
  }

  function handleGlobalKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (
      (screen === "vn-terminal" || screen === "sandbox") &&
      event.key === "/" &&
      modal.kind === "none" &&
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
    backdrop={stageView.backdrop}
    mood={stageView.mood}
    stage={stageView.stage}
    {audioEnabled}
    framing={stageFraming}
    exploreActive={isExploring}
    explorePaused={modal.kind !== "none"}
    {exploreResetKey}
    {exploreHotspots}
    {pickupBurst}
    {gitFx}
    onNearbyHotspot={handleNearbyHotspot}
    onInteractHotspot={handleInteractHotspot}
    onCalloutUpdate={(c) => (worldCallout = c)}
    onWebglReady={(ok) => (webglAvailable = ok)}
  />

  {#if screen === "title"}
    <StartScreen
      {hasSave}
      hasTimeline={timeline.nodes.length > 0}
      continueMission={currentMission}
      onNewGame={handleNewGame}
      onContinue={() => startChapter(currentMission)}
      onOpenChapters={() => (modal = { kind: "chapters" })}
      onOpenTimeline={() => (modal = { kind: "timeline" })}
      onOpenSandbox={() => loadSandbox(firstSandbox)}
      onOpenManual={() => (modal = { kind: "manual" })}
      onOpenSettings={() => (modal = { kind: "settings" })}
    />
  {:else if screen === "ending"}
    <EndingScreen
      ending={campaignEnding}
      {stats}
      {totalStars}
      maxStars={ALL_MISSIONS.length * 3}
      onOpenTimeline={() => (modal = { kind: "timeline" })}
      onPlayAgain={handleNewGame}
      onReturnTitle={() => (screen = "title")}
    />
  {:else}
    <main
      class="relative h-screen w-screen overflow-hidden flex flex-col justify-between"
      class:pointer-events-none={isExploring}
    >
      <header
        class="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-4 pt-3 shrink-0 pointer-events-auto"
      >
        <span
          data-hud-location
          class="paper-tag text-[11px] font-semibold tracking-wider uppercase px-3 py-1 truncate min-w-0"
        >
          {SCENE_LABELS[stageView.backdrop]}
        </span>

        {#if screen === "vn-intro" || screen === "vn-outro"}
          <div class="flex items-center gap-2 text-xs min-w-0 shrink">
            <span data-hud-chapter class="paper-tag px-3 py-1 font-semibold truncate min-w-0">
              Act {currentMission.act}, Ch. {currentMission.chapterNumber}: {currentMission.title}
            </span>
            <button
              type="button"
              class="paper-btn px-2.5 py-1 text-[11px] shrink-0"
              aria-label="Open Menu (Esc)"
              onclick={() => {
                modal = { kind: "menu" };
                playPaperClick(audioEnabled, 1.05, 0.055);
              }}
            >
              Menu
            </button>
          </div>
        {/if}
      </header>

      {#if screen === "vn-intro" || screen === "vn-outro"}
        {#if currentStep?.kind === "choice"}
          <ChoiceOverlay step={currentStep} onSelect={handleSelectChoice} />
        {:else if currentStep?.kind === "dialogue"}
          <DialogueBox
            step={currentStep}
            chapterLabel="Ch {currentMission.chapterNumber}: {currentMission.title}"
            phaseLabel={screen === "vn-outro" ? "Aftermath" : `Act ${currentMission.act}`}
            {stats}
            {instantText}
            {audioEnabled}
            onNext={handleNextStep}
          />
        {:else if currentStep?.kind === "explore"}
          <ExploreOverlay
            step={currentStep}
            hasRequiredItem={exploreCollectedIds.includes(currentStep.pickup.hotspotId)}
            collectedItems={exploreCollectedNames}
            nearby={nearbyHotspot}
            callout={worldCallout}
            {inspectNote}
            paused={modal.kind !== "none"}
            {webglAvailable}
            hotspots={exploreHotspots}
            onInteract={handleInteractHotspot}
            onDismissInspect={() => (inspectNote = null)}
          />
        {/if}
      {:else}
        <TerminalOverlay
          bind:this={terminalOverlayRef}
          mission={currentMission}
          sandbox={activeSandbox}
          {repo}
          entries={terminalEntries}
          {commandHistory}
          canUndo={undoStack.length > 0}
          {audioEnabled}
          {tilesEnabled}
          onToggleTiles={() => {
            tilesEnabled = !tilesEnabled;
            playPaperClick(audioEnabled, 1.12, 0.045);
          }}
          disaster={activeDisaster}
          onDismissDisaster={() => (activeDisaster = null)}
          onExecute={handleExecute}
          onClear={() => (terminalEntries = [])}
          onUndo={handleUndo}
          onReset={() => (activeSandbox ? loadSandbox(activeSandbox) : resetWorkspace(currentMission.setup()))}
          onOpenConflicts={(p) => {
            const paths = p ? [p] : getConflictedPaths(repo);
            if (paths.length > 0) modal = { kind: "conflict", paths };
          }}
          onOpenManual={() => (modal = { kind: "manual" })}
          onOpenMenu={() => {
            modal = { kind: "menu" };
            playPaperClick(audioEnabled, 1.05, 0.055);
          }}
        />
      {/if}
    </main>
  {/if}

  <GameMenuDialog
    open={modal.kind === "menu"}
    onOpenChange={(v) => {
      if (!v && modal.kind === "menu") closeModal();
    }}
    canOpenHistory={dialogueLog.length > 0 && screen !== "sandbox"}
    onOpenHistory={() => (modal = { kind: "history" })}
    onOpenChapters={() => (modal = { kind: "chapters" })}
    onOpenTimeline={() => (modal = { kind: "timeline" })}
    onOpenManual={() => (modal = { kind: "manual" })}
    onOpenSettings={() => (modal = { kind: "settings" })}
    onReturnTitle={() => {
      closeModal();
      screen = "title";
    }}
  />

  <StoryTimelineDialog
    open={modal.kind === "timeline"}
    onOpenChange={(v) => {
      if (!v && modal.kind === "timeline") closeModal();
    }}
    {timeline}
    onCheckout={handleCheckoutTimelineNode}
  />

  <ChapterDrawer
    open={modal.kind === "chapters"}
    onOpenChange={(v) => {
      if (!v && modal.kind === "chapters") closeModal();
    }}
    {activeMissionId}
    activeSandboxId={activeSandbox?.id ?? null}
    {completed}
    bind:unlockAll
    onSelectMission={startChapter}
    onSelectSandbox={loadSandbox}
  />

  <FieldManualDialog
    open={modal.kind === "manual"}
    onOpenChange={(v) => {
      if (!v && modal.kind === "manual") closeModal();
    }}
  />

  <DialogueHistoryDialog
    open={modal.kind === "history"}
    onOpenChange={(v) => {
      if (!v && modal.kind === "history") closeModal();
    }}
    entries={dialogueLog}
  />

  <SettingsDialog
    open={modal.kind === "settings"}
    onOpenChange={(v) => {
      if (!v && modal.kind === "settings") closeModal();
    }}
    bind:audioEnabled
    bind:instantText
    bind:duskPaperEnabled
    bind:tilesEnabled
  />

  <PatchStagerDialog
    open={modal.kind === "patch"}
    path={modal.kind === "patch" ? modal.path : ""}
    hunks={modal.kind === "patch" ? modal.hunks : []}
    onApply={(ids) => {
      if (modal.kind !== "patch") return;
      const p = modal.path;
      closeModal();
      commitModalMutation(`[patch-stage ${p}]`, applyPatchHunkSelection(repo, p, ids));
    }}
    onClose={closeModal}
  />

  <ConflictResolverDialog
    open={modal.kind === "conflict"}
    {repo}
    paths={modal.kind === "conflict" ? modal.paths : []}
    onResolve={(p, content) => commitModalMutation(`[resolve ${p}]`, applyConflictResolution(repo, p, content))}
    onClose={closeModal}
  />

  <RebaseEditorDialog
    open={modal.kind === "rebase"}
    base={modal.kind === "rebase" ? modal.base : ""}
    items={modal.kind === "rebase" ? modal.items : []}
    autosquash={modal.kind === "rebase" ? modal.autosquash : false}
    onApply={(items) => {
      closeModal();
      commitModalMutation("[interactive-rebase execute]", applyInteractiveRebasePlan(repo, items));
    }}
    onAbort={() => {
      if (repo.operation.type === "interactive-rebase-plan") handleExecute("git rebase --abort");
      closeModal();
    }}
  />
</div>
