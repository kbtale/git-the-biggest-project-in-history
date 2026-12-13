<script lang="ts">
  import { onMount } from "svelte";
  import { PapercraftDioramaEngine, type UiFramingMode } from "../../papercraft/diorama-engine";
  import type { BackdropId, MoodId, StageCharacter } from "../../vn/types";

  interface Props {
    backdrop: BackdropId;
    mood: MoodId;
    stage: StageCharacter[];
    audioEnabled: boolean;
    framing?: UiFramingMode;
  }

  let { backdrop, mood, stage, audioEnabled, framing = "center" }: Props = $props();

  let mountEl: HTMLDivElement | undefined = $state();
  let engine: PapercraftDioramaEngine | null = $state(null);
  let webglAvailable = $state(true);

  onMount(() => {
    if (!mountEl) return;

    let instance: PapercraftDioramaEngine | null = null;
    try {
      const probe = document.createElement("canvas");
      const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
      if (!gl) {
        webglAvailable = false;
        return;
      }
      instance = new PapercraftDioramaEngine(mountEl);
      instance.setAudioEnabled(audioEnabled);
      instance.setUiFraming(framing);
      instance.setMood(mood);
      instance.setBackdrop(backdrop);
      instance.setStage(stage);
      engine = instance;
    } catch (err) {
      instance?.dispose();
      instance = null;
      console.error("PapercraftStage init failed:", err);
      webglAvailable = false;
      return;
    }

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

    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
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
</script>

<div class="absolute inset-0 overflow-hidden select-none pointer-events-none" aria-hidden="true">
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
