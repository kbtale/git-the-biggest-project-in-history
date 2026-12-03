<script lang="ts">
  import type { PlayerStats, VnDialogueStep } from "../../vn/types";

  interface Props {
    step: VnDialogueStep;
    chapterLabel: string;
    phaseLabel: string;
    stats: PlayerStats;
    autoAdvance: boolean;
    instantText: boolean;
    canSkipToTerminal: boolean;
    onNext: () => void;
    onOpenHistory: () => void;
    onToggleAuto: () => void;
    onSkipToTerminal: () => void;
    onOpenManual: () => void;
    onOpenChapters: () => void;
    onOpenSettings: () => void;
    onReturnTitle: () => void;
  }

  let {
    step,
    chapterLabel,
    phaseLabel,
    stats,
    autoAdvance,
    instantText,
    canSkipToTerminal,
    onNext,
    onOpenHistory,
    onToggleAuto,
    onSkipToTerminal,
    onOpenManual,
    onOpenChapters,
    onOpenSettings,
    onReturnTitle,
  }: Props = $props();

  let revealedChars = $state(0);

  const isTyping = $derived(!instantText && revealedChars < step.text.length);
  const visibleText = $derived(instantText ? step.text : step.text.slice(0, revealedChars));

  const speakerAccent = $derived.by(() => {
    switch (step.speakerId) {
      case "maren":
        return "#34d399";
      case "trevor":
        return "#38bdf8";
      case "gavin":
        return "#a78bfa";
      case "gate":
        return "#f5b942";
      case "senator":
        return "#fb7185";
      default:
        return "#e2e8f0";
    }
  });

  $effect(() => {
    const fullText = step.text;
    if (instantText) {
      revealedChars = fullText.length;
      return;
    }
    revealedChars = 0;
    const timer = window.setInterval(() => {
      if (revealedChars < fullText.length) {
        revealedChars = Math.min(fullText.length, revealedChars + 2);
      } else {
        window.clearInterval(timer);
      }
    }, 16);
    return () => window.clearInterval(timer);
  });

  $effect(() => {
    if (!autoAdvance || isTyping) return;
    const delayMs = Math.max(1800, Math.min(4800, step.text.length * 36));
    const timer = window.setTimeout(() => {
      onNext();
    }, delayMs);
    return () => window.clearTimeout(timer);
  });

  function handleAdvance() {
    if (isTyping) {
      revealedChars = step.text.length;
      return;
    }
    onNext();
  }

  function handleKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if (event.key === " " || event.key === "Enter" || event.key === "ArrowRight") {
      if (target?.tagName === "BUTTON") return;
      event.preventDefault();
      handleAdvance();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="relative z-30 w-full max-w-5xl mx-auto px-3 sm:px-6 pb-3 sm:pb-5">
  <div class="flex flex-wrap items-end justify-between gap-2 mb-1.5 px-1">
    <div class="flex items-center gap-2">
      <span
        class="font-mono text-xs sm:text-sm font-bold tracking-wide px-3.5 py-1 rounded-t-md border border-b-0"
        style="background: rgba(11, 16, 26, 0.95); border-color: {speakerAccent}; color: {speakerAccent};"
      >
        {step.speaker}
      </span>
      {#if step.role}
        <span
          class="hidden sm:inline font-mono text-[11px] uppercase tracking-wider px-2 py-0.5 rounded border"
          style="background: rgba(11, 16, 26, 0.85); border-color: rgba(148, 163, 184, 0.25); color: #cbd5e1;"
        >
          {step.role}
        </span>
      {/if}
    </div>

    <div class="hidden md:flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider">
      <span
        class="px-2 py-0.5 rounded border"
        style="background: rgba(11, 16, 26, 0.85); border-color: rgba(52, 211, 153, 0.35); color: #34d399;"
      >
        Sanity {stats.sanity}
      </span>
      <span
        class="px-2 py-0.5 rounded border"
        style="background: rgba(11, 16, 26, 0.85); border-color: rgba(167, 139, 250, 0.35); color: #c4b5fd;"
      >
        Cynicism {stats.cynicism}
      </span>
      <span
        class="px-2 py-0.5 rounded border"
        style="background: rgba(11, 16, 26, 0.85); border-color: rgba(56, 189, 248, 0.35); color: #7dd3fc;"
      >
        Corporate {stats.corporate}
      </span>
    </div>
  </div>

  <div
    class="rounded-xl rounded-tl-none border shadow-2xl backdrop-blur-md overflow-hidden"
    style="background: rgba(10, 15, 24, 0.93); border-color: rgba(148, 163, 184, 0.36); box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7);"
  >
    <button
      type="button"
      class="w-full text-left px-5 sm:px-6 pt-4 pb-4 min-h-[112px] sm:min-h-[124px] flex flex-col justify-between cursor-pointer bg-transparent border-0"
      style="color: #f8fafc;"
      onclick={handleAdvance}
      aria-label={isTyping ? "Reveal full dialogue line" : "Continue dialogue"}
    >
      <p class="m-0 text-base sm:text-[17px] leading-relaxed font-normal tracking-[0.005em]">
        {visibleText}
      </p>

      <div class="flex items-center justify-between gap-2 pt-3 font-mono text-[11px]">
        <span style="color: #94a3b8;">
          {chapterLabel} // {phaseLabel}
        </span>
        <span
          class="font-semibold uppercase tracking-widest {isTyping ? '' : 'vn-pulse'}"
          style="color: {speakerAccent};"
        >
          {isTyping ? "Click / Space to reveal" : "Click / Space to continue >"}
        </span>
      </div>
    </button>

    <div
      class="px-4 py-2 border-t flex flex-wrap items-center justify-center sm:justify-between gap-x-4 gap-y-1.5 font-mono text-[11px]"
      style="background: rgba(7, 10, 16, 0.92); border-color: rgba(148, 163, 184, 0.22); color: #cbd5e1;"
    >
      <div class="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1">
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-mono text-[11px]"
          style="color: #cbd5e1;"
          onclick={onOpenHistory}
        >
          History
        </button>
        {#if canSkipToTerminal}
          <button
            type="button"
            class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-mono text-[11px]"
            style="color: #f5b942;"
            onclick={onSkipToTerminal}
          >
            Skip to Terminal
          </button>
        {/if}
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-mono text-[11px]"
          style="color: {autoAdvance ? '#34d399' : '#cbd5e1'};"
          onclick={onToggleAuto}
        >
          Auto: {autoAdvance ? "ON" : "OFF"}
        </button>
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-mono text-[11px]"
          style="color: #38bdf8;"
          onclick={onOpenManual}
        >
          Manual
        </button>
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-mono text-[11px]"
          style="color: #cbd5e1;"
          onclick={onOpenChapters}
        >
          Chapters
        </button>
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-mono text-[11px]"
          style="color: #cbd5e1;"
          onclick={onOpenSettings}
        >
          Settings
        </button>
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-mono text-[11px]"
          style="color: #94a3b8;"
          onclick={onReturnTitle}
        >
          Title
        </button>
      </div>
    </div>
  </div>
</div>
