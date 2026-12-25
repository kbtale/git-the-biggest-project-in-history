<script lang="ts">
  import { playKeyTick, playPaperClick } from "../audio/sound";
  import {
    appendTileToInput,
    buildCommandTiles,
    popLastTokenFromInput,
  } from "../engine/command-tiles";
  import { getAutocompleteSuggestions } from "../engine/executor";
  import { dissectCommand } from "../engine/parser";
  import { getActiveWorktree } from "../engine/repo-helpers";
  import type { RepoState, TerminalLine } from "../engine/types";
  import CommandTileTray from "./CommandTileTray.svelte";

  export interface TerminalEntry {
    id: number;
    prompt: string;
    command: string;
    lines: TerminalLine[];
    coachTip?: string;
  }

  interface Props {
    repo: RepoState;
    entries: TerminalEntry[];
    commandHistory: string[];
    compact?: boolean;
    audioEnabled?: boolean;
    tilesEnabled?: boolean;
    guidedCommand?: string;
    onExecute: (command: string) => void;
    onClear: () => void;
  }

  let {
    repo,
    entries,
    commandHistory,
    compact = false,
    audioEnabled = true,
    tilesEnabled = false,
    guidedCommand,
    onExecute,
    onClear,
  }: Props = $props();

  let input = $state("");
  let historyIndex = $state(-1);
  let showSuggestions = $state(false);
  let selectedSuggestion = $state(0);
  let inputEl: HTMLInputElement | undefined = $state();
  let scrollEl: HTMLDivElement | undefined = $state();

  const activeWt = $derived(getActiveWorktree(repo));
  const promptBranch = $derived(
    activeWt.head.type === "branch" ? activeWt.head.name : `detached:${activeWt.head.commit}`,
  );
  const worktreeShort = $derived(activeWt.path.split("/").pop() ?? "providence-365");
  const promptText = $derived(`intern@${worktreeShort} (${promptBranch})$`);
  const dissected = $derived(input.trim().length > 0 ? dissectCommand(input) : []);
  const suggestions = $derived(showSuggestions ? getAutocompleteSuggestions(repo, input) : []);
  const commandTiles = $derived(
    tilesEnabled ? buildCommandTiles(repo, input, guidedCommand) : [],
  );

  function pickCommandTile(insert: string) {
    input = appendTileToInput(input, insert);
    showSuggestions = false;
    playPaperClick(audioEnabled, 1.32, 0.032);
    inputEl?.focus();
  }

  function popCommandTile() {
    input = popLastTokenFromInput(input);
    showSuggestions = false;
    playPaperClick(audioEnabled, 0.96, 0.028);
    inputEl?.focus();
  }

  $effect(() => {
    if (entries.length >= 0 && scrollEl) {
      scrollEl.scrollTop = scrollEl.scrollHeight;
    }
  });

  export function focusInput() {
    inputEl?.focus();
  }

  export function setInput(value: string) {
    input = value;
    showSuggestions = false;
    selectedSuggestion = 0;
    inputEl?.focus();
  }

  function toneColor(tone: TerminalLine["tone"]): string {
    switch (tone) {
      case "success":
      case "diff-add":
        return "var(--accent-signal)";
      case "error":
      case "diff-del":
        return "var(--accent-danger)";
      case "warning":
      case "tip":
        return "var(--accent-amber)";
      case "accent":
      case "diff-hunk":
        return "var(--accent-cyan)";
      case "muted":
        return "var(--text-muted)";
      default:
        return "var(--text-primary)";
    }
  }

  const TRAILING_SPACE_RE = /\s$/;
  const WHITESPACE_SPLIT_RE = /\s+/;

  function applySuggestion(value: string) {
    const endsWithSpace = TRAILING_SPACE_RE.test(input);
    if (endsWithSpace) {
      input = `${input}${value} `;
    } else {
      const parts = input.split(WHITESPACE_SPLIT_RE);
      parts[parts.length - 1] = value;
      input = `${parts.join(" ")} `;
    }
    showSuggestions = false;
    selectedSuggestion = 0;
    inputEl?.focus();
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    showSuggestions = false;
    historyIndex = -1;
    input = "";
    onExecute(trimmed);
  }

  function handleTabKey() {
    const list = getAutocompleteSuggestions(repo, input);
    if (list.length === 1 && list[0]) {
      applySuggestion(list[0].value);
      return;
    }
    if (list.length <= 1) return;
    const picked = list[selectedSuggestion];
    if (showSuggestions && picked) applySuggestion(picked.value);
    else {
      showSuggestions = true;
      selectedSuggestion = 0;
    }
  }

  function handleHistoryArrow(dir: -1 | 1) {
    if (showSuggestions && suggestions.length > 0) {
      selectedSuggestion = (selectedSuggestion + dir + suggestions.length) % suggestions.length;
      return;
    }
    if (dir === -1) {
      if (commandHistory.length === 0) return;
      historyIndex = Math.min(commandHistory.length - 1, historyIndex + 1);
      input = commandHistory[commandHistory.length - 1 - historyIndex] ?? "";
      return;
    }
    if (historyIndex <= 0) {
      historyIndex = -1;
      input = "";
      return;
    }
    historyIndex -= 1;
    input = commandHistory[commandHistory.length - 1 - historyIndex] ?? "";
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      onClear();
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      handleTabKey();
      return;
    }
    if (event.key === "Escape" && showSuggestions) {
      event.stopPropagation();
      showSuggestions = false;
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      handleHistoryArrow(event.key === "ArrowUp" ? -1 : 1);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      playKeyTick(audioEnabled);
    }
  }

  const TOKEN_BORDER: Record<string, string> = {
    flag: "var(--accent-cyan)",
    unknown: "var(--accent-danger)",
  };
  const TOKEN_COLOR: Record<string, string> = {
    flag: "var(--accent-cyan)",
    subcommand: "var(--accent-signal)",
    unknown: "var(--accent-danger)",
  };
</script>

<section
  class="flex flex-col {compact ? 'crt-bezel' : 'h-full min-h-0'} rounded-lg border overflow-hidden font-mono"
  style={compact
    ? undefined
    : "background: var(--surface-terminal); border-color: var(--border-hairline);"}
  aria-label="Interactive Git Terminal"
>
  {#if entries.length > 0 || !compact}
    <div
      bind:this={scrollEl}
      class="{compact ? 'max-h-48' : 'flex-1 min-h-0'} overflow-y-auto overflow-x-hidden p-3.5 space-y-2.5 text-xs leading-relaxed"
      role="log"
      aria-live="polite"
    >
      {#if entries.length === 0}
        <p class="m-0" style="color: var(--text-muted);">
          Type a Git command below and press Enter. Press <code style="color: var(--accent-cyan);">Tab</code> to autocomplete or type <code style="color: var(--accent-cyan);">help</code>.
        </p>
      {/if}

      {#each entries as entry (entry.id)}
        <div class="space-y-0.5">
          <div class="flex items-baseline gap-2 flex-wrap">
            <span style="color: var(--accent-signal);">{entry.prompt}</span>
            <span class="font-semibold" style="color: var(--text-primary);">{entry.command}</span>
          </div>
          {#each entry.lines as l, idx (`${entry.id}-${idx}`)}
            <pre
              class="m-0 whitespace-pre-wrap break-words font-mono text-xs"
              style="color: {toneColor(l.tone)};"
            >{l.text}</pre>
          {/each}
          {#if entry.coachTip}
            <div
              class="mt-1 px-2.5 py-1.5 rounded border text-[11px]"
              style="background: var(--surface-panel); border-color: var(--accent-amber); color: var(--accent-amber);"
            >
              Maren: {entry.coachTip}
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {/if}

  {#if dissected.length > 0}
    <section
      class="px-3 py-1.5 border-t flex flex-wrap items-center gap-1.5 text-[11px] shrink-0"
      style="background: var(--surface-panel); border-color: var(--border-hairline);"
      aria-label="Live command and flag dissector"
    >
      <span class="uppercase tracking-wider text-[10px]" style="color: var(--text-muted);">
        Dissector:
      </span>
      {#each dissected as tok, idx (`${tok.raw}-${idx}`)}
        <span
          class="inline-flex flex-wrap items-baseline gap-1 px-1.5 py-0.5 rounded border max-w-full"
          style="background: var(--surface-desk); border-color: {TOKEN_BORDER[tok.kind] ?? 'var(--border-hairline)'};"
          title={tok.summary}
        >
          <span
            class="font-semibold"
            style="color: {TOKEN_COLOR[tok.kind] ?? 'var(--accent-amber)'};"
          >
            {tok.raw}
          </span>
          <span class="break-words" style="color: var(--text-muted);">{tok.summary}</span>
        </span>
      {/each}
    </section>
  {/if}

  {#if showSuggestions && suggestions.length > 0}
    <section
      class="px-2 py-1.5 border-t max-h-36 overflow-y-auto space-y-0.5 text-xs shrink-0"
      style="background: var(--surface-elevated); border-color: var(--border-strong);"
      aria-label="Autocomplete suggestions"
    >
      {#each suggestions as item, idx (`${item.kind}-${item.value}`)}
        <button
          type="button"
          class="w-full text-left px-2 py-1 rounded flex items-center justify-between gap-3 cursor-pointer"
          style="background: {idx === selectedSuggestion ? 'var(--surface-panel)' : 'transparent'}; color: var(--text-primary);"
          onclick={() => applySuggestion(item.value)}
        >
          <span class="font-semibold" style="color: var(--accent-cyan);">{item.value}</span>
          <span class="truncate text-[11px]" style="color: var(--text-muted);">{item.description}</span>
        </button>
      {/each}
    </section>
  {/if}

  {#if tilesEnabled && commandTiles.length > 0}
    <CommandTileTray
      tiles={commandTiles}
      canPop={input.trim().length > 0}
      onPick={pickCommandTile}
      onPop={popCommandTile}
    />
  {/if}

  <form
    onsubmit={handleSubmit}
    class="px-3.5 {compact ? 'py-3' : 'py-2'} {entries.length > 0 || !compact ? 'border-t' : ''} flex items-center gap-2.5 shrink-0"
    style="background: var(--surface-terminal); border-color: var(--border-strong);"
  >
    <label for="git-terminal-input" class="{compact ? 'text-sm' : 'text-xs'} font-semibold shrink-0" style="color: var(--accent-signal);">
      {promptText}
    </label>
    <input
      id="git-terminal-input"
      bind:this={inputEl}
      bind:value={input}
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      placeholder={compact ? "Type the command here and press Enter..." : "Enter a git command (Tab to complete)..."}
      onkeydown={handleKeyDown}
      oninput={() => {
        showSuggestions = false;
      }}
      class="flex-1 min-w-0 bg-transparent border-0 outline-none {compact ? 'crt-input text-sm' : 'text-xs'} font-mono"
      style="color: var(--text-primary);"
    />
    <button
      type="submit"
      class="paper-btn paper-btn-primary px-3.5 {compact ? 'py-1.5 text-xs' : 'py-1 text-[11px]'}"
    >
      Run
    </button>
  </form>
</section>
