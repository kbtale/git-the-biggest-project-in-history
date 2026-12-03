<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import type { MissionDefinition } from "../../campaign";
  import CharacterSilhouette from "./CharacterSilhouette.svelte";
  import SceneBackdrop from "./SceneBackdrop.svelte";

  interface Props {
    hasSave: boolean;
    continueMission: MissionDefinition;
    completedCount: number;
    totalMissions: number;
    totalStars: number;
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
    completedCount,
    totalMissions,
    totalStars,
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
  class="relative h-screen w-screen overflow-hidden flex flex-col justify-between"
  style="background: #070b11; color: #f1f5f9;"
>
  <SceneBackdrop backdrop="sub-basement" mood="normal" />

  <CharacterSilhouette
    character={{ id: "maren", position: "left", pose: "calm", speaking: false }}
    showTag={true}
  />
  <CharacterSilhouette
    character={{ id: "gate", position: "right", pose: "ominous", speaking: false }}
    showTag={true}
  />

  <div
    class="relative z-10 px-6 pt-12 pb-3 flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.2em]"
    style="color: #94a3b8;"
  >
    <span>HEAVIG-OS v9.4 // SUB-BASEMENT TERMINAL</span>
    <span>CAMPAIGN {completedCount}/{totalMissions} | {totalStars} STARS</span>
  </div>

  <div class="relative z-20 flex-1 flex items-center justify-center px-4 py-4">
    <div
      class="w-full max-w-xl rounded-xl border p-6 sm:p-8 backdrop-blur-md shadow-2xl vn-panel-enter"
      style="background: rgba(10, 15, 24, 0.88); border-color: rgba(52, 211, 153, 0.42); box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(52, 211, 153, 0.14);"
    >
      <div class="flex items-center gap-2 mb-3">
        <span
          class="font-mono text-[11px] font-bold uppercase tracking-[0.22em] px-2.5 py-0.5 rounded border"
          style="border-color: #f5b942; color: #f5b942; background: rgba(245, 185, 66, 0.1);"
        >
          HEAVIG CORP PRESENTS
        </span>
        <span class="font-mono text-[11px] uppercase tracking-widest" style="color: #34d399;">
          INTERACTIVE GIT VISUAL NOVEL
        </span>
      </div>

      <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight m-0 text-white">
        GIT: THE BIGGEST PROJECT IN HISTORY
      </h1>

      <p class="mt-2.5 mb-6 text-sm leading-relaxed" style="color: #cbd5e1;">
        Day 1 at One Heavig Way. Project PROVIDENCE is supposed to define the future of mankind by
        Q4. Nobody left in the building knows how Git works except the terminal blinking in front
        of you.
      </p>

      <nav aria-label="Main menu" class="flex flex-col gap-2.5">
        {#if hasSave}
          <Button
            class="tactile-btn w-full flex items-center justify-between px-4 py-3 rounded-lg border font-mono text-sm font-bold tracking-wider uppercase cursor-pointer"
            style="background: #34d399; border-color: #34d399; color: #05130e;"
            onclick={onContinue}
          >
            <span>Continue Campaign</span>
            <span class="text-xs opacity-85">
              Ch {continueMission.chapterNumber}: {continueMission.title}
            </span>
          </Button>
        {/if}

        <Button
          class="tactile-btn w-full flex items-center justify-between px-4 py-3 rounded-lg border font-mono text-sm font-bold tracking-wider uppercase cursor-pointer"
          style={hasSave
            ? "background: rgba(245, 185, 66, 0.12); border-color: #f5b942; color: #fde68a;"
            : "background: #34d399; border-color: #34d399; color: #05130e;"}
          onclick={onNewGame}
        >
          <span>{hasSave ? "New Game (Day 1)" : "New Game"}</span>
          <span class="text-xs opacity-80">Start Act I</span>
        </Button>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <Button
            class="tactile-btn px-3.5 py-2.5 rounded-lg border font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer text-left flex items-center justify-between"
            style="background: rgba(20, 29, 44, 0.85); border-color: rgba(148, 163, 184, 0.35); color: #f1f5f9;"
            onclick={onOpenChapters}
          >
            <span>Chapter Select</span>
            <span style="color: #f5b942;">16 Acts</span>
          </Button>

          <Button
            class="tactile-btn px-3.5 py-2.5 rounded-lg border font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer text-left flex items-center justify-between"
            style="background: rgba(20, 29, 44, 0.85); border-color: rgba(148, 163, 184, 0.35); color: #f1f5f9;"
            onclick={onOpenSandbox}
          >
            <span>Sandbox Lab</span>
            <span style="color: #38bdf8;">Free Play</span>
          </Button>

          <Button
            class="tactile-btn px-3.5 py-2.5 rounded-lg border font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer text-left flex items-center justify-between"
            style="background: rgba(20, 29, 44, 0.85); border-color: rgba(148, 163, 184, 0.35); color: #f1f5f9;"
            onclick={onOpenManual}
          >
            <span>Field Manual</span>
            <span style="color: #34d399;">200+ Flags</span>
          </Button>

          <Button
            class="tactile-btn px-3.5 py-2.5 rounded-lg border font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer text-left flex items-center justify-between"
            style="background: rgba(20, 29, 44, 0.85); border-color: rgba(148, 163, 184, 0.35); color: #f1f5f9;"
            onclick={onOpenSettings}
          >
            <span>Settings</span>
            <span style="color: #a78bfa;">CRT / Audio</span>
          </Button>
        </div>
      </nav>
    </div>
  </div>

  <footer
    class="relative z-10 px-6 py-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] border-t backdrop-blur-sm"
    style="background: rgba(8, 12, 18, 0.78); border-color: rgba(148, 163, 184, 0.2); color: #94a3b8;"
  >
    <span>100% IN-BROWSER GIT ENGINE // REAL COMMANDS &amp; FLAGS</span>
    <span>PRESS NEW GAME TO CLOCK IN AT ONE HEAVIG WAY</span>
  </footer>
</section>
