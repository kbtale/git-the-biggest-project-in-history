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
        return "var(--moss)";
      case "trevor":
        return "var(--teal)";
      case "gavin":
        return "var(--plum)";
      case "gate":
        return "var(--amber)";
      case "senator":
        return "var(--accent)";
      default:
        return "var(--ink)";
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

<div class="relative z-30 w-full max-w-4xl mx-auto px-3 sm:px-6 pb-3 sm:pb-5 vn-panel-enter">
  <div class="flex flex-wrap items-end justify-between gap-2 mb-1.5 px-1">
    <div class="flex items-center gap-2">
      <span
        class="paper-tag text-xs sm:text-sm font-bold tracking-wide px-3.5 py-1"
        style="color: {speakerAccent};"
      >
        {step.speaker}
      </span>
      {#if step.role}
        <span
          class="hidden sm:inline paper-tag text-[11px] uppercase tracking-wider px-2.5 py-0.5"
          style="color: var(--ink-soft);"
        >
          {step.role}
        </span>
      {/if}
    </div>

    <div class="hidden md:flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase">
      <span class="paper-tag px-2.5 py-0.5" style="color: var(--moss);">
        Sanity <em class="font-normal">{stats.sanity}</em>
      </span>
      <span class="paper-tag px-2.5 py-0.5" style="color: var(--plum);">
        Cynicism <em class="font-normal">{stats.cynicism}</em>
      </span>
      <span class="paper-tag px-2.5 py-0.5" style="color: var(--teal);">
        Corporate <em class="font-normal">{stats.corporate}</em>
      </span>
    </div>
  </div>

  <div class="paper-panel overflow-hidden">
    <button
      type="button"
      class="w-full text-left px-5 sm:px-6 pt-4 pb-4 min-h-[112px] sm:min-h-[124px] flex flex-col justify-between cursor-pointer bg-transparent border-0"
      style="color: var(--ink);"
      onclick={handleAdvance}
      aria-label={isTyping ? "Reveal full dialogue line" : "Continue dialogue"}
    >
      <p class="m-0 text-base sm:text-[17px] leading-relaxed font-normal">
        {visibleText}
      </p>

      <div class="flex items-center justify-between gap-2 pt-3 text-xs">
        <span style="color: var(--ink-muted);">
          {chapterLabel} ({phaseLabel})
        </span>
        <span
          class="font-semibold uppercase tracking-widest {isTyping ? '' : 'vn-pulse'}"
          style="color: {speakerAccent};"
        >
          {isTyping ? "Click / Space to reveal" : "Continue >"}
        </span>
      </div>
    </button>

    <div
      class="px-5 py-2 border-t flex flex-wrap items-center justify-center sm:justify-between gap-x-4 gap-y-1.5 text-xs"
      style="background: rgb(61 44 34 / 0.06); border-color: var(--border-hairline); color: var(--ink-soft);"
    >
      <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-semibold"
          style="color: var(--ink-soft);"
          onclick={onOpenHistory}
        >
          History
        </button>
        {#if canSkipToTerminal}
          <button
            type="button"
            class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-semibold"
            style="color: var(--accent);"
            onclick={onSkipToTerminal}
          >
            Skip to Terminal
          </button>
        {/if}
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-semibold"
          style="color: {autoAdvance ? 'var(--moss)' : 'var(--ink-soft)'};"
          onclick={onToggleAuto}
        >
          Auto: {autoAdvance ? "ON" : "OFF"}
        </button>
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-semibold"
          style="color: var(--teal);"
          onclick={onOpenManual}
        >
          Manual
        </button>
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-semibold"
          style="color: var(--ink-soft);"
          onclick={onOpenChapters}
        >
          Chapters
        </button>
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-semibold"
          style="color: var(--ink-soft);"
          onclick={onOpenSettings}
        >
          Settings
        </button>
        <button
          type="button"
          class="cursor-pointer bg-transparent border-0 p-0 hover:underline font-semibold"
          style="color: var(--ink-muted);"
          onclick={onReturnTitle}
        >
          Title
        </button>
      </div>
    </div>
  </div>
</div>
