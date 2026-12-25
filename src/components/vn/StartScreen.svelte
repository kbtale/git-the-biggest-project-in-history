<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import type { MissionDefinition } from "../../campaign";

  interface Props {
    hasSave: boolean;
    hasTimeline: boolean;
    continueMission: MissionDefinition;
    onNewGame: () => void;
    onContinue: () => void;
    onOpenChapters: () => void;
    onOpenTimeline: () => void;
    onOpenSandbox: () => void;
    onOpenManual: () => void;
    onOpenSettings: () => void;
  }

  let {
    hasSave,
    hasTimeline,
    continueMission,
    onNewGame,
    onContinue,
    onOpenChapters,
    onOpenTimeline,
    onOpenSandbox,
    onOpenManual,
    onOpenSettings,
  }: Props = $props();
</script>

<section
  aria-label="Title screen"
  class="relative z-20 h-screen w-screen overflow-y-auto flex items-center justify-center px-4 py-6 bg-[#1e140d]/16"
>
  <div class="paper-panel w-full max-w-lg p-7 sm:p-9 vn-panel-enter">
    <div class="paper-neatline p-5 sm:p-6">
      <h1
        class="text-3xl sm:text-4xl font-bold tracking-tight leading-tight m-0"
        style="color: var(--ink);"
      >
        GIT: THE BIGGEST PROJECT IN HISTORY
      </h1>

      <p class="mt-3 mb-7 text-base leading-relaxed" style="color: var(--ink-soft);">
        Heavig Corp gave you production push access by accident and lost everyone who knew Git.
        The terminal is in the basement.
      </p>

      <nav aria-label="Main menu" class="flex flex-col gap-3">
        {#if hasSave}
          <Button
            class="paper-btn paper-btn-primary w-full flex items-center justify-between px-4 py-3 text-xs sm:text-sm"
            onclick={onContinue}
          >
            <span>Continue</span>
            <span class="font-mono text-xs opacity-90">Ch {continueMission.chapterNumber}</span>
          </Button>
        {/if}

        <Button
          class="paper-btn {hasSave ? '' : 'paper-btn-primary'} w-full px-4 py-3 text-xs sm:text-sm text-center"
          onclick={onNewGame}
        >
          New Game
        </Button>

        {#if hasTimeline}
          <Button
            class="paper-btn w-full px-4 py-2.5 text-xs text-center"
            onclick={onOpenTimeline}
          >
            Story Timeline
          </Button>
        {/if}

        <div class="grid grid-cols-2 gap-3 pt-1">
          <Button class="paper-btn px-3 py-2.5 text-xs text-center" onclick={onOpenChapters}>
            Chapters
          </Button>

          <Button class="paper-btn px-3 py-2.5 text-xs text-center" onclick={onOpenSandbox}>
            Sandbox
          </Button>

          <Button class="paper-btn px-3 py-2.5 text-xs text-center" onclick={onOpenManual}>
            Field Manual
          </Button>

          <Button class="paper-btn px-3 py-2.5 text-xs text-center" onclick={onOpenSettings}>
            Settings
          </Button>
        </div>
      </nav>
    </div>
  </div>
</section>
