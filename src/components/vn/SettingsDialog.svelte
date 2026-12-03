<script lang="ts">
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { Field, FieldLabel } from "@ui-sdk/svelte/field";
  import { Switch, SwitchThumb } from "@ui-sdk/svelte/switch";

  interface Props {
    open: boolean;
    audioEnabled: boolean;
    crtEnabled: boolean;
    instantText: boolean;
    blueprintEnabled: boolean;
  }

  let {
    open = $bindable(false),
    audioEnabled = $bindable(true),
    crtEnabled = $bindable(true),
    instantText = $bindable(false),
    blueprintEnabled = $bindable(false),
  }: Props = $props();
</script>

<Dialog bind:open>
  <DialogBackdrop class="fixed inset-0 bg-black/75 z-50" />
  <DialogContent
    class="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(92vw,460px)] rounded-xl border shadow-2xl overflow-hidden"
    style="background: var(--surface-panel); border-color: var(--border-strong); color: var(--text-primary);"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-2"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div>
        <DialogTitle class="text-sm font-mono font-semibold m-0">
          Heavig-OS Display &amp; Audio Settings
        </DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--text-secondary);">
          Customize CRT presentation, dialogue pacing, and terminal themes.
        </DialogDescription>
      </div>
      <DialogClose
        aria-label="Close settings"
        class="px-2 py-1 rounded border font-mono text-xs cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-secondary);"
      >
        Esc
      </DialogClose>
    </div>

    <div class="p-4 space-y-3.5">
      <Field class="flex items-center justify-between gap-4 cursor-pointer">
        <FieldLabel class="text-xs font-mono" style="color: var(--text-primary);">
          CRT Scanlines &amp; Phosphor Vignette
        </FieldLabel>
        <Switch
          bind:checked={crtEnabled}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent-signal)] data-unchecked:bg-[var(--surface-elevated)]"
          style="border-color: var(--border-hairline);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--text-primary);"
          />
        </Switch>
      </Field>

      <Field class="flex items-center justify-between gap-4 cursor-pointer">
        <FieldLabel class="text-xs font-mono" style="color: var(--text-primary);">
          Terminal &amp; Comms Sound Effects
        </FieldLabel>
        <Switch
          bind:checked={audioEnabled}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent-signal)] data-unchecked:bg-[var(--surface-elevated)]"
          style="border-color: var(--border-hairline);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--text-primary);"
          />
        </Switch>
      </Field>

      <Field class="flex items-center justify-between gap-4 cursor-pointer">
        <FieldLabel class="text-xs font-mono" style="color: var(--text-primary);">
          Instant Dialogue Text (Skip Typewriter)
        </FieldLabel>
        <Switch
          bind:checked={instantText}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent-amber)] data-unchecked:bg-[var(--surface-elevated)]"
          style="border-color: var(--border-hairline);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--text-primary);"
          />
        </Switch>
      </Field>

      <Field class="flex items-center justify-between gap-4 cursor-pointer">
        <FieldLabel class="text-xs font-mono" style="color: var(--text-primary);">
          Blueprint Light Terminal Theme
        </FieldLabel>
        <Switch
          bind:checked={blueprintEnabled}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent-cyan)] data-unchecked:bg-[var(--surface-elevated)]"
          style="border-color: var(--border-hairline);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--text-primary);"
          />
        </Switch>
      </Field>
    </div>
  </DialogContent>
</Dialog>
