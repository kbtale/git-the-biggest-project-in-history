<script lang="ts">
  import {
    Drawer,
    DrawerBackdrop,
    DrawerClose,
    DrawerContent,
    DrawerDescription,
    DrawerTitle,
    DrawerTrigger,
  } from "@ui-sdk/svelte/drawer";
  import { Field, FieldLabel } from "@ui-sdk/svelte/field";
  import { Switch, SwitchThumb } from "@ui-sdk/svelte/switch";
  import { ALL_MISSIONS, type MissionDefinition, SANDBOX_PRESETS, type SandboxPreset } from "../campaign";

  export interface ChapterRecord {
    stars: 1 | 2 | 3;
    bestCommands: number;
  }

  interface Props {
    open?: boolean;
    hideTrigger?: boolean;
    activeMissionId: string;
    activeSandboxId: string | null;
    completed: Record<string, ChapterRecord>;
    unlockAll: boolean;
    onSelectMission: (mission: MissionDefinition) => void;
    onSelectSandbox: (preset: SandboxPreset) => void;
  }

  let {
    open = $bindable(false),
    hideTrigger = false,
    activeMissionId,
    activeSandboxId,
    completed,
    unlockAll = $bindable(),
    onSelectMission,
    onSelectSandbox,
  }: Props = $props();

  const acts = [1, 2, 3, 4] as const;

  const highestUnlockedChapter = $derived.by(() => {
    let maxDone = 0;
    for (const m of ALL_MISSIONS) {
      if (completed[m.id]) {
        maxDone = Math.max(maxDone, m.chapterNumber);
      }
    }
    return maxDone + 1;
  });

  function isUnlocked(mission: MissionDefinition): boolean {
    return unlockAll || mission.chapterNumber <= highestUnlockedChapter;
  }

  function pickMission(mission: MissionDefinition) {
    if (!isUnlocked(mission)) return;
    onSelectMission(mission);
    open = false;
  }

  function pickSandbox(preset: SandboxPreset) {
    onSelectSandbox(preset);
    open = false;
  }
</script>

<Drawer bind:open side="left">
  {#if !hideTrigger}
    <DrawerTrigger
      class="tactile-btn font-mono text-xs px-2.5 py-1 rounded border cursor-pointer"
      style="border-color: var(--border-strong); color: var(--accent-amber);"
    >
      Chapters ({Object.keys(completed).length}/{ALL_MISSIONS.length})
    </DrawerTrigger>
  {/if}
  <DrawerBackdrop class="fixed inset-0 bg-black/75 z-50" />
  <DrawerContent
    class="fixed inset-y-0 left-0 z-50 w-[min(92vw,420px)] flex flex-col border-r shadow-2xl overflow-hidden"
    style="background: var(--surface-panel); border-color: var(--border-strong); color: var(--text-primary);"
  >
    <div
      class="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-hairline);"
    >
      <div>
        <DrawerTitle class="text-sm font-semibold m-0 font-mono">
          Project PROVIDENCE Campaign
        </DrawerTitle>
        <DrawerDescription class="text-xs m-0 mt-0.5" style="color: var(--text-secondary);">
          16 escalating Git crises plus Free-Play Sandbox presets.
        </DrawerDescription>
      </div>
      <DrawerClose
        aria-label="Close chapters drawer"
        class="px-2 py-1 rounded border font-mono text-xs cursor-pointer"
        style="border-color: var(--border-strong); color: var(--text-secondary);"
      >
        Esc
      </DrawerClose>
    </div>

    <div
      class="px-4 py-2.5 border-b flex items-center justify-between shrink-0"
      style="background: var(--surface-desk); border-color: var(--border-hairline);"
    >
      <Field class="flex items-center justify-between w-full gap-3 text-xs font-mono cursor-pointer select-none">
        <FieldLabel style="color: var(--text-secondary);">
          Unlock all chapters (Senior Mode)
        </FieldLabel>
        <Switch
          bind:checked={unlockAll}
          class="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors data-checked:bg-[var(--accent-amber)] data-unchecked:bg-[var(--surface-elevated)]"
          style="border-color: var(--border-hairline);"
        >
          <SwitchThumb
            class="block h-3.5 w-3.5 rounded-full transition-transform translate-x-0.5 data-checked:translate-x-4"
            style="background: var(--text-primary);"
          />
        </Switch>
      </Field>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
      {#each acts as actNum (actNum)}
        {const actMissions = $derived(ALL_MISSIONS.filter((m) => m.act === actNum))}
        <div class="space-y-1.5">
          <div class="font-mono text-[11px] font-semibold uppercase tracking-wider px-1" style="color: var(--accent-amber);">
            {actMissions[0]?.actTitle ?? `Act ${actNum}`}
          </div>
          {#each actMissions as mission (mission.id)}
            {const unlocked = $derived(isUnlocked(mission))}
            {const record = $derived(completed[mission.id])}
            {const active = $derived(!activeSandboxId && activeMissionId === mission.id)}
            <button
              type="button"
              disabled={!unlocked}
              onclick={() => pickMission(mission)}
              class="w-full text-left px-3 py-2 rounded border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style="background: {active ? 'var(--surface-elevated)' : 'var(--surface-desk)'}; border-color: {active ? 'var(--accent-cyan)' : record ? 'var(--accent-signal)' : 'var(--border-hairline)'};"
            >
              <div class="flex items-center justify-between gap-2 font-mono text-xs">
                <span class="font-semibold" style="color: var(--text-primary);">
                  {String(mission.chapterNumber).padStart(2, "0")}. {mission.title}
                </span>
                {#if record}
                  <span style="color: var(--accent-amber);">
                    {"*".repeat(record.stars)} ({record.bestCommands}/{mission.par})
                  </span>
                {:else if !unlocked}
                  <span style="color: var(--text-muted);">LOCKED</span>
                {:else}
                  <span style="color: var(--text-muted);">Par {mission.par}</span>
                {/if}
              </div>
              <div class="text-[11px] font-mono mt-0.5 truncate" style="color: var(--text-muted);">
                {mission.featuredCommands.join(", ")}
              </div>
            </button>
          {/each}
        </div>
      {/each}

      <div class="space-y-1.5 pt-2 border-t" style="border-color: var(--border-hairline);">
        <div class="font-mono text-[11px] font-semibold uppercase tracking-wider px-1" style="color: var(--accent-cyan);">
          Free-Play Sandbox Mode
        </div>
        {#each SANDBOX_PRESETS as preset (preset.id)}
          {const active = $derived(activeSandboxId === preset.id)}
          <button
            type="button"
            onclick={() => pickSandbox(preset)}
            class="w-full text-left px-3 py-2 rounded border cursor-pointer"
            style="background: {active ? 'var(--surface-elevated)' : 'var(--surface-desk)'}; border-color: {active ? 'var(--accent-cyan)' : 'var(--border-hairline)'};"
          >
            <div class="font-mono text-xs font-semibold" style="color: var(--text-primary);">
              {preset.name}
            </div>
            <div class="text-[11px] mt-0.5" style="color: var(--text-secondary);">
              {preset.description}
            </div>
          </button>
        {/each}
      </div>
    </div>
  </DrawerContent>
</Drawer>
