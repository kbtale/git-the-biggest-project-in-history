<script lang="ts">
  import { Field, FieldLabel } from "@ui-sdk/svelte/field";
  import { Switch, SwitchThumb } from "@ui-sdk/svelte/switch";
  import { safeReadStorage, safeWriteStorage } from "./security/safe-storage";

  type ThemeMode = "war-room" | "blueprint";

  const THEME_STORAGE_KEY = "heavig.providence.theme";

  function isThemeMode(value: unknown): value is ThemeMode {
    return value === "war-room" || value === "blueprint";
  }

  let blueprintEnabled = $state(
    safeReadStorage(THEME_STORAGE_KEY, isThemeMode, "war-room") === "blueprint",
  );

  const activeTheme = $derived<ThemeMode>(blueprintEnabled ? "blueprint" : "war-room");

  $effect(() => {
    document.documentElement.dataset.theme = activeTheme;
    safeWriteStorage(THEME_STORAGE_KEY, activeTheme);
  });
</script>

<div class="min-h-screen flex flex-col" style="background: var(--surface-desk); color: var(--text-primary);">
  <header
    class="h-12 px-4 flex items-center justify-between border-b"
    style="background: var(--surface-panel); border-color: var(--border-hairline);"
  >
    <div class="flex items-center gap-3">
      <span
        class="font-mono text-xs font-semibold uppercase tracking-widest px-2 py-0.5 rounded border"
        style="border-color: var(--accent-amber); color: var(--accent-amber);"
      >
        HEAVIG CORP
      </span>
      <h1 class="text-sm font-semibold tracking-tight">
        Git: The Biggest Project in History
      </h1>
    </div>

    <Field class="inline-flex items-center gap-2 text-xs font-mono cursor-pointer select-none">
      <FieldLabel style="color: var(--text-secondary);">Blueprint Light</FieldLabel>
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
  </header>

  <main class="flex-1 flex items-center justify-center p-6">
    <section
      class="w-full max-w-2xl rounded-lg border p-6 space-y-4"
      style="background: var(--surface-panel); border-color: var(--border-hairline);"
    >
      <p class="font-mono text-xs uppercase tracking-widest" style="color: var(--accent-signal);">
        heavig/providence-365 // Sub-Basement B Terminal
      </p>
      <h2 class="text-2xl font-semibold tracking-tight">
        Welcome to Project PROVIDENCE.
      </h2>
      <p class="text-sm leading-relaxed" style="color: var(--text-secondary);">
        Leadership has promised Wall Street an AI substrate that resolves human uncertainty by Q4.
        Someone also gave you push access on Day 1. The repository engine and mission desk are online
        and ready for your first incident.
      </p>
      <div
        class="rounded border px-3 py-2 font-mono text-xs"
        style="background: var(--surface-desk); border-color: var(--border-hairline); color: var(--text-muted);"
      >
        intern@providence-365 (main)$ git status -sb
      </div>
    </section>
  </main>
</div>
