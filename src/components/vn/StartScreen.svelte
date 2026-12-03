<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import type { MissionDefinition } from "../../campaign";
  import CharacterSilhouette from "./CharacterSilhouette.svelte";
  import SceneBackdrop from "./SceneBackdrop.svelte";

  interface Props {
    hasSave: boolean;
    continueMission: MissionDefinition;
    onNewGame: () => void;
    onContinue: () => void;
    onOpenChapters: () => void;
    onOpenSandbox: () => void;
    onOpenManual: () => void;
    onOpenSettings: () => void;
  }

  let {
    hasSave,
    continueMission,
    onNewGame,
    onContinue,
    onOpenChapters,
    onOpenSandbox,
    onOpenManual,
    onOpenSettings,
  }: Props = $props();
</script>

<section
  aria-label="Title screen"
  class="relative h-screen w-screen overflow-hidden flex items-center justify-center px-4"
  style="background: #070b11; color: #f1f5f9;"
>
  <SceneBackdrop backdrop="sub-basement" mood="normal" showLocation={false} />

  <CharacterSilhouette
    character={{ id: "maren", position: "left", pose: "calm", speaking: false }}
    showTag={true}
  />
  <CharacterSilhouette
    character={{ id: "gate", position: "right", pose: "ominous", speaking: false }}
    showTag={true}
  />

  <div
    class="relative z-20 w-full max-w-lg rounded-xl border p-7 sm:p-9 backdrop-blur-md shadow-2xl vn-panel-enter"
    style="background: rgba(10, 15, 24, 0.88); border-color: rgba(148, 163, 184, 0.3); box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);"
  >
    <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight m-0 text-white">
      GIT: THE BIGGEST PROJECT IN HISTORY
    </h1>

    <p class="mt-3 mb-7 text-sm leading-relaxed" style="color: #cbd5e1;">
      Day 1 at One Heavig Way. Project PROVIDENCE ships by Q4, and you are the only person left in
      Sub-Basement B with a blinking terminal.
    </p>

    <nav aria-label="Main menu" class="flex flex-col gap-2.5">
      {#if hasSave}
        <Button
          class="tactile-btn w-full flex items-center justify-between px-4 py-3 rounded-lg border font-mono text-sm font-bold tracking-wider uppercase cursor-pointer"
          style="background: #34d399; border-color: #34d399; color: #05130e;"
          onclick={onContinue}
        >
          <span>Continue</span>
          <span class="text-xs opacity-80">Ch {continueMission.chapterNumber}</span>
        </Button>
      {/if}

      <Button
        class="tactile-btn w-full px-4 py-3 rounded-lg border font-mono text-sm font-bold tracking-wider uppercase cursor-pointer text-center"
        style={hasSave
          ? "background: rgba(20, 29, 44, 0.9); border-color: rgba(148, 163, 184, 0.4); color: #f8fafc;"
          : "background: #34d399; border-color: #34d399; color: #05130e;"}
        onclick={onNewGame}
      >
        New Game
      </Button>

      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <Button
          class="tactile-btn px-3.5 py-2.5 rounded-lg border font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer text-center"
          style="background: rgba(20, 29, 44, 0.85); border-color: rgba(148, 163, 184, 0.32); color: #f1f5f9;"
          onclick={onOpenChapters}
        >
          Chapters
        </Button>

        <Button
          class="tactile-btn px-3.5 py-2.5 rounded-lg border font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer text-center"
          style="background: rgba(20, 29, 44, 0.85); border-color: rgba(148, 163, 184, 0.32); color: #f1f5f9;"
          onclick={onOpenSandbox}
        >
          Sandbox
        </Button>

        <Button
          class="tactile-btn px-3.5 py-2.5 rounded-lg border font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer text-center"
          style="background: rgba(20, 29, 44, 0.85); border-color: rgba(148, 163, 184, 0.32); color: #f1f5f9;"
          onclick={onOpenManual}
        >
          Field Manual
        </Button>

        <Button
          class="tactile-btn px-3.5 py-2.5 rounded-lg border font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer text-center"
          style="background: rgba(20, 29, 44, 0.85); border-color: rgba(148, 163, 184, 0.32); color: #f1f5f9;"
          onclick={onOpenSettings}
        >
          Settings
        </Button>
      </div>
    </nav>
  </div>
</section>
