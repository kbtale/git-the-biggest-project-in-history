<script lang="ts">
  import { onMount } from "svelte";
  import type {
    PapercraftDioramaEngine,
    ProjectedCallout,
    UiFramingMode,
  } from "../../papercraft/diorama-engine";
  import type { DioramaGitFxEvent } from "../../papercraft/git-fx";
  import type { RoomHotspot } from "../../papercraft/room-layouts";
  import type { BackdropId, MoodId, StageCharacter } from "../../vn/types";

  interface Props {
    backdrop: BackdropId;
    mood: MoodId;
    stage: StageCharacter[];
    audioEnabled: boolean;
    framing?: UiFramingMode;
    exploreActive?: boolean;
    explorePaused?: boolean;
    exploreResetKey?: string;
    exploreHotspots?: RoomHotspot[];
    pickupBurst?: { seq: number; x: number; z: number } | null;
    gitFx?: DioramaGitFxEvent | null;
    onNearbyHotspot?: (hotspot: RoomHotspot | null) => void;
    onInteractHotspot?: (hotspot: RoomHotspot) => void;
    onCalloutUpdate?: (callout: ProjectedCallout | null) => void;
    onWebglReady?: (available: boolean) => void;
  }

  let {
    backdrop,
    mood,
    stage,
    audioEnabled,
    framing = "center",
    exploreActive = false,
    explorePaused = false,
    exploreResetKey = "",
    exploreHotspots = [],
    pickupBurst = null,
    gitFx = null,
    onNearbyHotspot,
    onInteractHotspot,
    onCalloutUpdate,
    onWebglReady,
  }: Props = $props();

  let mountEl: HTMLDivElement | undefined = $state();
  let engine: PapercraftDioramaEngine | null = $state(null);
  let webglAvailable = $state(true);
  const pressedKeys = new Set<string>();

  const MOVE_KEY_CODES = new Set([
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
  ]);

  function pushMoveVector(): void {
    if (!engine) return;
    if (!exploreActive || explorePaused) {
      engine.setMoveInput(0, 0);
      return;
    }
    const left = pressedKeys.has("KeyA") || pressedKeys.has("ArrowLeft") ? 1 : 0;
    const right = pressedKeys.has("KeyD") || pressedKeys.has("ArrowRight") ? 1 : 0;
    const up = pressedKeys.has("KeyW") || pressedKeys.has("ArrowUp") ? 1 : 0;
    const down = pressedKeys.has("KeyS") || pressedKeys.has("ArrowDown") ? 1 : 0;
    engine.setMoveInput(right - left, down - up);
  }

  function clearKeys(): void {
    pressedKeys.clear();
    engine?.setMoveInput(0, 0);
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (!exploreActive || explorePaused) return;
    if (!MOVE_KEY_CODES.has(event.code)) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    event.preventDefault();
    pressedKeys.add(event.code);
    pushMoveVector();
  }

  function handleKeyup(event: KeyboardEvent): void {
    if (!pressedKeys.delete(event.code)) return;
    pushMoveVector();
  }

  function handleStagePointerDown(event: PointerEvent): void {
    if (!exploreActive || explorePaused || !engine || !mountEl) return;
    if (event.button !== 0) return;
    const rect = mountEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    engine.handleFloorClick(ndcX, ndcY);
  }

  onMount(() => {
    if (!mountEl) return;

    let instance: PapercraftDioramaEngine | null = null;
    let unmounted = false;

    const onResize = () => {
      if (mountEl && instance) {
        instance.resize(mountEl.clientWidth, mountEl.clientHeight);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!instance || window.innerWidth === 0 || window.innerHeight === 0) return;
      const nx = (event.clientX / window.innerWidth) * 2 - 1;
      const ny = (event.clientY / window.innerHeight) * 2 - 1;
      instance.setPointerNormalized(nx, ny);
    };

    const init = async () => {
      if (!mountEl) return;
      try {
        const probe = document.createElement("canvas");
        const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
        if (!gl) {
          webglAvailable = false;
          onWebglReady?.(false);
          return;
        }
        const { PapercraftDioramaEngine: EngineCtor } = await import(
          "../../papercraft/diorama-engine"
        );
        if (unmounted || !mountEl) return;
        onWebglReady?.(true);
        instance = new EngineCtor(mountEl);
        instance.setAudioEnabled(audioEnabled);
        instance.setUiFraming(framing);
        instance.setMood(mood);
        instance.setBackdrop(backdrop);
        instance.setStage(stage);
        instance.setExploreCallbacks(
          (h) => onNearbyHotspot?.(h),
          (h) => onInteractHotspot?.(h),
        );
        instance.setCalloutCallback((c) => onCalloutUpdate?.(c));
        engine = instance;
      } catch (err) {
        instance?.dispose();
        instance = null;
        if (!unmounted) {
          console.error("PapercraftStage init failed:", err);
          webglAvailable = false;
          onWebglReady?.(false);
        }
      }
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", clearKeys);
    void init();

    return () => {
      unmounted = true;
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", clearKeys);
      instance?.dispose();
      engine = null;
    };
  });

  $effect(() => {
    engine?.setAudioEnabled(audioEnabled);
  });

  $effect(() => {
    engine?.setUiFraming(framing);
  });

  $effect(() => {
    engine?.setMood(mood);
  });

  $effect(() => {
    engine?.setBackdrop(backdrop);
  });

  $effect(() => {
    engine?.setStage(stage);
  });

  $effect(() => {
    engine?.setExploreCallbacks(
      (h) => onNearbyHotspot?.(h),
      (h) => onInteractHotspot?.(h),
    );
  });

  $effect(() => {
    engine?.setCalloutCallback((c) => onCalloutUpdate?.(c));
  });

  let lastBurstSeq = 0;
  let lastGitFxSeq = 0;

  $effect(() => {
    if (pickupBurst && pickupBurst.seq !== lastBurstSeq) {
      lastBurstSeq = pickupBurst.seq;
      engine?.triggerPickupBurst(pickupBurst.x, pickupBurst.z);
    }
  });

  $effect(() => {
    if (gitFx && gitFx.seq !== lastGitFxSeq) {
      lastGitFxSeq = gitFx.seq;
      engine?.triggerGitFx(gitFx.kind);
    }
  });

  $effect(() => {
    engine?.setExploreMode(exploreActive, exploreHotspots, exploreResetKey);
    if (!exploreActive) clearKeys();
  });

  $effect(() => {
    if (explorePaused) clearKeys();
  });
</script>

<svelte:window onkeydown={handleKeydown} onkeyup={handleKeyup} />

<div
  class="absolute inset-0 overflow-hidden select-none"
  class:pointer-events-none={!exploreActive}
  class:pointer-events-auto={exploreActive}
  class:cursor-pointer={exploreActive}
  onpointerdown={handleStagePointerDown}
  aria-hidden="true"
>
  <div
    bind:this={mountEl}
    class="absolute inset-0"
    style="background: #d8d0be;"
  ></div>

  {#if !webglAvailable}
    <div
      class="absolute inset-0"
      style="background: radial-gradient(circle at 38% 30%, #f3ead6, #d4c6ac 78%);"
    ></div>
  {/if}
</div>
