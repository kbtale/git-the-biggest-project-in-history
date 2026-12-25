import { describe, expect, it } from "vitest";
import {
  appendTileToInput,
  buildCommandTiles,
  popLastTokenFromInput,
  splitShellTokensPreservingQuotes,
} from "./command-tiles";
import { createBaseRepoState } from "./repo-helpers";

describe("command tile generator", () => {
  it("preserves quoted messages and highlights the next guided token", () => {
    const repo = createBaseRepoState({ initialFiles: { "alignment.ts": "0.94" } });
    const tokens = splitShellTokensPreservingQuotes('git commit -m "feat: calibrate threshold"');
    expect(tokens).toEqual(["git", "commit", "-m", '"feat: calibrate threshold"']);

    const initial = buildCommandTiles(repo, "", 'git commit -m "feat: calibrate threshold"');
    expect(initial[0]?.insert).toBe("git");
    expect(initial[0]?.kind).toBe("guided");

    const afterGit = buildCommandTiles(repo, "git", 'git commit -m "feat: calibrate threshold"');
    expect(afterGit[0]?.insert).toBe("commit");
    expect(afterGit[0]?.kind).toBe("guided");
    expect(afterGit.length).toBeLessThanOrEqual(8);
  });

  it("emits starter commands, subcommand flags, branches, and files when unguided", () => {
    const repo = createBaseRepoState({ initialFiles: { "notes.md": "hello" } });
    const starters = buildCommandTiles(repo, "");
    expect(starters.some((t) => t.insert === "git status")).toBe(true);
    expect(starters.length).toBeLessThanOrEqual(8);

    const addTiles = buildCommandTiles(repo, "git add");
    expect(addTiles.some((t) => t.kind === "flag")).toBe(true);
    expect(addTiles.some((t) => t.insert === "notes.md")).toBe(true);
  });

  it("appends and pops tokens cleanly", () => {
    let input = "";
    input = appendTileToInput(input, "git");
    input = appendTileToInput(input, "commit");
    input = appendTileToInput(input, "-m");
    input = appendTileToInput(input, '"feat: save"');
    expect(input).toBe('git commit -m "feat: save"');
    expect(popLastTokenFromInput(input)).toBe("git commit -m");
    expect(popLastTokenFromInput("git")).toBe("");
  });
});
