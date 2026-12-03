<script lang="ts">
  import type { VnChoiceOption, VnChoiceStep } from "../../vn/types";

  interface Props {
    step: VnChoiceStep;
    onSelect: (option: VnChoiceOption) => void;
  }

  let { step, onSelect }: Props = $props();

  function handleKeydown(event: KeyboardEvent) {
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

<div
  class="fixed inset-0 z-30 flex flex-col items-center justify-center px-4 pb-36 pointer-events-none"
>
  <fieldset
    class="w-full max-w-2xl flex flex-col gap-3 pointer-events-auto vn-panel-enter border-0 p-0 m-0"
  >
    <legend class="sr-only">{step.prompt}</legend>

    {#each step.options as option, idx (option.id)}
      <button
        type="button"
        class="tactile-btn vn-choice-bar w-full px-5 py-3.5 rounded-lg border text-left flex items-center gap-3.5 cursor-pointer backdrop-blur-md shadow-xl"
        style="background: rgba(11, 18, 30, 0.93); border-color: rgba(52, 211, 153, 0.55); color: #f8fafc;"
        onclick={() => onSelect(option)}
      >
        <span
          class="font-mono text-xs font-bold w-6 h-6 rounded flex items-center justify-center shrink-0 border"
          style="background: rgba(52, 211, 153, 0.14); border-color: #34d399; color: #34d399;"
        >
          {idx + 1}
        </span>
        <span class="text-sm sm:text-base font-medium leading-snug">{option.label}</span>
      </button>
    {/each}
  </fieldset>
</div>
