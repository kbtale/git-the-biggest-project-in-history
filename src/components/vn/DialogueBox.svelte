<script lang="ts">
  import type { PlayerStats, VnDialogueStep } from "../../vn/types";

  interface Props {
    step: VnDialogueStep;
    chapterLabel: string;
    phaseLabel: string;
    stats: PlayerStats;
    instantText: boolean;
    onNext: () => void;
  }

  let { step, chapterLabel, phaseLabel, stats, instantText, onNext }: Props = $props();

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

  const REVEAL_CHARS_PER_SEC = 125;

  $effect(() => {
    const fullText = step.text;
    if (instantText) {
      revealedChars = fullText.length;
      return;
    }
    revealedChars = 0;
    let rafId = 0;
    let startTs = 0;

    const tick = (now: number) => {
      if (startTs === 0) startTs = now;
      const nextCount = Math.min(
        fullText.length,
        Math.floor(((now - startTs) / 1000) * REVEAL_CHARS_PER_SEC),
      );
      if (nextCount > revealedChars) revealedChars = nextCount;
      if (revealedChars < fullText.length) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  });

  function handleAdvance() {
    if (isTyping) {
      revealedChars = step.text.length;
      return;
    }
    onNext();
  }

  function handleKeydown(event: KeyboardEvent) {
    if (document.querySelector('[role="dialog"]')) return;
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
    <div class="flex flex-wrap items-center gap-2 min-w-0">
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
      {#if step.ripple}
        <span
          class="paper-tag text-[11px] font-semibold italic px-2.5 py-0.5"
          style="color: var(--accent);"
          data-story-ripple
        >
          {step.ripple}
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
  </div>
</div>
