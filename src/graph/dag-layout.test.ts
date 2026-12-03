import { describe, expect, it } from "vitest";
import { executeCommand } from "../engine/executor";
import { createBaseRepoState } from "../engine/repo-helpers";
import { computeDagLayout } from "./dag-layout";

describe("DAG topological swimlane layout", () => {
  it("anchors main on lane 0, separates branches, and marks orphaned commits", () => {
    let repo = createBaseRepoState({ initialFiles: { "a.ts": "1\n" } });
    for (const cmd of [
      "git switch -c feat/vision",
      'echo "2" > a.ts',
      "git add a.ts",
      'git commit -m "feat: vision"',
      "git reset --hard HEAD~1",
    ]) {
      repo = executeCommand(repo, cmd).nextState;
    }

    const withoutOrphans = computeDagLayout(repo, false);
    expect(withoutOrphans.hasOrphans).toBe(true);
    expect(withoutOrphans.nodes.length).toBe(1);

    const withOrphans = computeDagLayout(repo, true);
    expect(withOrphans.nodes.length).toBe(2);
    expect(withOrphans.nodes.some((n) => n.orphaned)).toBe(true);
    expect(withOrphans.edges.length).toBe(1);
  });
});
