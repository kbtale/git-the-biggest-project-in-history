import type {
  ExecutionResult,
  GraphAnimationEvent,
  RepoState,
  TerminalLine,
  UiAction,
} from "../types";

export function line(text: string, tone: TerminalLine["tone"] = "default"): TerminalLine {
  return { text, tone };
}

export function ok(
  nextState: RepoState,
  lines: TerminalLine[] = [],
  events: GraphAnimationEvent[] = [],
  extra?: { coachTip?: string; uiAction?: UiAction },
): ExecutionResult {
  return {
    nextState,
    lines,
    exitCode: 0,
    events,
    ...(extra?.coachTip ? { coachTip: extra.coachTip } : {}),
    ...(extra?.uiAction ? { uiAction: extra.uiAction } : {}),
  };
}

export function err(
  state: RepoState,
  message: string,
  coachTip?: string,
  extra?: { lines?: TerminalLine[]; events?: GraphAnimationEvent[]; uiAction?: UiAction },
): ExecutionResult {
  return {
    nextState: state,
    lines: extra?.lines ?? [line(message, "error")],
    exitCode: 1,
    events: extra?.events ?? [],
    ...(coachTip ? { coachTip } : {}),
    ...(extra?.uiAction ? { uiAction: extra.uiAction } : {}),
  };
}
