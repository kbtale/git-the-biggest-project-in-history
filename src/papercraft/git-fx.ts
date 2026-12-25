import type { GraphAnimationEvent } from "../engine/types";

export type DioramaGitFxKind =
  | "commit-card"
  | "stash-folder"
  | "conflict-alarm"
  | "reset-sweep"
  | "reflog-rescue"
  | "branch-split";

export interface DioramaGitFxEvent {
  seq: number;
  kind: DioramaGitFxKind;
}

const RESET_CMD_RE = /^\s*git\s+reset\b/i;
const REFLOG_CMD_RE = /^\s*git\s+reflog\b/i;

export function deriveDioramaGitFx(
  events: readonly GraphAnimationEvent[],
  command: string,
  exitCode: number,
  mutated: boolean,
): DioramaGitFxKind | null {
  if (events.some((e) => e.type === "conflict-triggered")) return "conflict-alarm";
  if (events.some((e) => e.type === "stash-pushed" || e.type === "stash-popped")) {
    return "stash-folder";
  }
  if (mutated && RESET_CMD_RE.test(command)) return "reset-sweep";
  if (exitCode === 0 && REFLOG_CMD_RE.test(command)) return "reflog-rescue";
  if (
    events.some(
      (e) =>
        e.type === "commit-created" ||
        e.type === "commits-rebased" ||
        e.type === "history-rewritten",
    )
  ) {
    return "commit-card";
  }
  if (events.some((e) => e.type === "branch-created" || e.type === "worktree-added")) {
    return "branch-split";
  }
  return null;
}
