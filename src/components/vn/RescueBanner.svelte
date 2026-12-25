<script lang="ts">
  import type { GitDisasterAlert } from "../../engine/disaster-detector";

  interface Props {
    disaster: GitDisasterAlert;
    onFillCommand: (command: string) => void;
    onDismiss: () => void;
  }

  let { disaster, onFillCommand, onDismiss }: Props = $props();
</script>

<section
  class="mx-3 mt-2.5 px-3 py-2 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0"
  style="background: rgb(156 67 43 / 0.1); border-color: var(--accent);"
  aria-label="Emergency rescue guidance"
  data-rescue-banner
>
  <div class="space-y-1 min-w-0">
    <div class="flex flex-wrap items-center gap-2">
      <span class="ink-stamp">{disaster.badge}</span>
      <span class="text-xs font-bold" style="color: var(--ink);">
        {disaster.headline}
      </span>
    </div>
    <p class="m-0 text-[11px] leading-snug" style="color: var(--ink-soft);">
      Maren: {disaster.marenLine}
    </p>
  </div>

  <div class="flex items-center gap-2 shrink-0">
    <button
      type="button"
      class="paper-btn paper-btn-primary px-2.5 py-1 text-[10px] font-mono"
      onclick={() => onFillCommand(disaster.rescueCommand)}
    >
      Fill: {disaster.rescueCommand}
    </button>
    <button
      type="button"
      class="paper-btn px-2 py-1 text-[10px]"
      aria-label="Dismiss rescue banner"
      onclick={onDismiss}
    >
      Dismiss
    </button>
  </div>
</section>
