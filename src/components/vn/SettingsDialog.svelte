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
    onOpenChange: (open: boolean) => void;
    audioEnabled: boolean;
    instantText: boolean;
    duskPaperEnabled: boolean;
    tilesEnabled: boolean;
  }

  let {
    open,
    onOpenChange,
    audioEnabled = $bindable(true),
    instantText = $bindable(false),
    duskPaperEnabled = $bindable(false),
    tilesEnabled = $bindable(false),
  }: Props = $props();
</script>

<Dialog {open} {onOpenChange}>
  <DialogBackdrop class="fixed inset-0 bg-[#1e140d]/65 z-50" />
  <DialogContent
    class="paper-panel fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[min(92vw,460px)] overflow-hidden"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-2"
      style="background: rgb(61 44 34 / 0.06); border-color: var(--border-hairline);"
    >
      <div>
        <DialogTitle class="text-sm font-bold m-0">Settings</DialogTitle>
        <DialogDescription class="text-xs m-0 mt-0.5" style="color: var(--ink-soft);">
          Audio, dialogue pacing, and cardstock lighting.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close settings" class="paper-btn px-2.5 py-1 text-xs">
        Esc
      </DialogClose>
    </div>

    <div class="p-4 space-y-4">
      <Field class="flex items-center justify-between gap-4 cursor-pointer">
        <FieldLabel class="text-sm" style="color: var(--ink);">
          Paper Flap &amp; Chime Sound
        </FieldLabel>
        <Switch
          bind:checked={audioEnabled}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent)] data-unchecked:bg-[var(--edge)]"
          style="border-color: var(--border-strong);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--core);"
          />
        </Switch>
      </Field>

      <Field class="flex items-center justify-between gap-4 cursor-pointer">
        <FieldLabel class="text-sm" style="color: var(--ink);">
          Instant Dialogue Text
        </FieldLabel>
        <Switch
          bind:checked={instantText}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent)] data-unchecked:bg-[var(--edge)]"
          style="border-color: var(--border-strong);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--core);"
          />
        </Switch>
      </Field>

      <Field class="flex items-center justify-between gap-4 cursor-pointer">
        <FieldLabel class="text-sm" style="color: var(--ink);">
          Dark Archival Cardstock UI
        </FieldLabel>
        <Switch
          bind:checked={duskPaperEnabled}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent)] data-unchecked:bg-[var(--edge)]"
          style="border-color: var(--border-strong);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--core);"
          />
        </Switch>
      </Field>
      <Field class="flex items-center justify-between gap-4 cursor-pointer">
        <FieldLabel class="text-sm" style="color: var(--ink);">
          Clickable Command Tiles
        </FieldLabel>
        <Switch
          bind:checked={tilesEnabled}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent)] data-unchecked:bg-[var(--edge)]"
          style="border-color: var(--border-strong);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--core);"
          />
        </Switch>
      </Field>
    </div>
  </DialogContent>
</Dialog>
