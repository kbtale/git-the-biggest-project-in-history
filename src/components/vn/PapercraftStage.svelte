<script lang="ts">
  import { onMount } from "svelte";
  import { PapercraftDioramaEngine } from "../../papercraft/diorama-engine";
  import type { BackdropId, MoodId, StageCharacter } from "../../vn/types";

  interface Props {
    backdrop: BackdropId;
    mood: MoodId;
    stage: StageCharacter[];
    audioEnabled: boolean;
    showLocation?: boolean;
  }

  let { backdrop, mood, stage, audioEnabled, showLocation = true }: Props = $props();

  let mountEl: HTMLDivElement | undefined = $state();
  let engine: PapercraftDioramaEngine | null = $state(null);
  let webglAvailable = $state(true);

  const sceneLabel = $derived.by(() => {
    switch (backdrop) {
      case "lobby":
        return "One Heavig Way, Atrium Lobby";
      case "sub-basement":
        return "Sub-Basement B, Terminal Bay 04";
      case "boardroom":
        return "Floor 42, Boardroom";
      case "server-vault":
        return "Cold Vault 07";
      case "keynote-stage":
        return "Auditorium Alpha";
      case "airport-feed":
        return "Airport Gate B14";
      case "rooftop-rain":
        return "Observation Deck, 23:19";
      case "senate-chamber":
        return "Capitol Oversight Room 216";
    }
  });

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

  {#if showLocation}
    <div
      class="paper-tag absolute top-3 left-4 text-[11px] font-semibold tracking-wider uppercase px-3 py-1"
    >
      {sceneLabel}
    </div>
  {/if}
</div>
