import { describe, expect, it } from "vitest";
import { deriveDioramaGitFx } from "./git-fx";

describe("diorama git fx mapping", () => {
  it("maps git events and commands to physical papercraft reactions", () => {
    expect(
      deriveDioramaGitFx(
        [{ type: "conflict-triggered", paths: ["pricing.ts"] }],
        "git merge feat",
        1,
        true,
      ),
    ).toBe("conflict-alarm");

    expect(deriveDioramaGitFx([{ type: "stash-pushed", count: 1 }], "git stash", 0, true)).toBe(
      "stash-folder",
    );

    expect(deriveDioramaGitFx([], "git reset --hard HEAD~1", 0, true)).toBe("reset-sweep");

    expect(deriveDioramaGitFx([], "git reflog", 0, false)).toBe("reflog-rescue");

    expect(
      deriveDioramaGitFx(
        [{ type: "commit-created", hash: "abc123", parents: [], branch: "main" }],
        'git commit -m "feat: save"',
        0,
        true,
      ),
    ).toBe("commit-card");

    expect(
      deriveDioramaGitFx(
        [{ type: "branch-created", name: "feat/x", target: "abc123" }],
        "git switch -c feat/x",
        0,
        true,
      ),
    ).toBe("branch-split");

    expect(deriveDioramaGitFx([], "git status", 0, false)).toBeNull();
    expect(deriveDioramaGitFx([], "git log --oneline", 0, false)).toBeNull();
  });
});
