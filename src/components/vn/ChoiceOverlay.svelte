<script lang="ts">
  import type { VnChoiceOption, VnChoiceStep } from "../../vn/types";

  interface Props {
    step: VnChoiceStep;
    onSelect: (option: VnChoiceOption) => void;
  }

  let { step, onSelect }: Props = $props();

  function handleKeydown(event: KeyboardEvent) {
    if (document.querySelector('[role="dialog"]')) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    const num = Number(event.key);
    if (Number.isInteger(num) && num >= 1 && num <= step.options.length) {
      const picked = step.options[num - 1];
      if (picked) {
        event.preventDefault();
        onSelect(picked);
      }
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="relative z-30 w-full max-w-3xl mx-auto px-3 sm:px-6 pb-3 sm:pb-5 vn-panel-enter">
  <div class="paper-panel px-4 sm:px-5 py-3.5 sm:py-4 space-y-3">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <p class="m-0 text-sm sm:text-base font-semibold leading-snug" style="color: var(--ink);">
        {step.prompt}
      </p>
      <span class="text-[11px] italic shrink-0" style="color: var(--ink-muted);">
        Keys 1-{step.options.length}
      </span>
    </div>

    <fieldset class="flex flex-col gap-2 border-0 p-0 m-0">
      <legend class="sr-only">{step.prompt}</legend>

      {#each step.options as option, idx (option.id)}
        <button
          type="button"
          class="paper-choice-slip w-full px-4 py-2.5 text-left flex items-center gap-3 cursor-pointer"
          onclick={() => onSelect(option)}
        >
          <span
            class="font-mono text-xs font-bold w-6 h-6 rounded flex items-center justify-center shrink-0"
            style="background: var(--accent); color: var(--core);"
          >
            {idx + 1}
          </span>
          <span class="text-sm sm:text-[15px] font-medium leading-snug">{option.label}</span>
        </button>
      {/each}
    </fieldset>
  </div>
</div>
