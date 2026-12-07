import type { DiffHunk, DiffHunkLine } from "./types";

export interface LineDiffOp {
  kind: "context" | "add" | "del";
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export function splitLines(content: string): string[] {
  if (content === "") return [];
  const lines = content.replaceAll("\r\n", "\n").split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function buildLcsTable(a: string[], b: string[]): number[][] {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    if (!row || !nextRow) continue;
    for (let j = n - 1; j >= 0; j--) {
      row[j] =
        a[i] === b[j] ? (nextRow[j + 1] ?? 0) + 1 : Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  return dp;
}

function stepLcsPair(
  a: string[],
  b: string[],
  dp: number[][],
  i: number,
  j: number,
  ops: LineDiffOp[],
): [number, number] {
  if (a[i] === b[j]) {
    ops.push({ kind: "context", text: a[i] ?? "", oldLine: i + 1, newLine: j + 1 });
    return [i + 1, j + 1];
  }
  if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
    ops.push({ kind: "del", text: a[i] ?? "", oldLine: i + 1, newLine: null });
    return [i + 1, j];
  }
  ops.push({ kind: "add", text: b[j] ?? "", oldLine: null, newLine: j + 1 });
  return [i, j + 1];
}

export function diffLines(oldContent: string, newContent: string): LineDiffOp[] {
  const a = splitLines(oldContent);
  const b = splitLines(newContent);
  const dp = buildLcsTable(a, b);
  const ops: LineDiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) [i, j] = stepLcsPair(a, b, dp, i, j, ops);
  while (i < a.length) {
    ops.push({ kind: "del", text: a[i] ?? "", oldLine: i + 1, newLine: null });
    i++;
  }
  while (j < b.length) {
    ops.push({ kind: "add", text: b[j] ?? "", oldLine: null, newLine: j + 1 });
    j++;
  }
  return ops;
}

function mergeHunkRanges(ops: LineDiffOp[], contextLines: number): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (let idx = 0; idx < ops.length; idx++) {
    if (ops[idx]?.kind === "context") continue;
    const start = Math.max(0, idx - contextLines);
    const end = Math.min(ops.length - 1, idx + contextLines);
    const prev = ranges[ranges.length - 1];
    if (prev && start <= prev[1] + 1) prev[1] = Math.max(prev[1], end);
    else ranges.push([start, end]);
  }
  return ranges;
}

export function buildDiffHunks(
  oldContent: string,
  newContent: string,
  contextLines = 2,
): DiffHunk[] {
  const ops = diffLines(oldContent, newContent);
  return mergeHunkRanges(ops, contextLines).map(([start, end], index) => {
    const slice = ops.slice(start, end + 1);
    const lines: DiffHunkLine[] = slice.map((op) => ({ kind: op.kind, text: op.text }));
    const oldLines = slice.filter((op) => op.kind !== "add");
    const newLines = slice.filter((op) => op.kind !== "del");
    const oldStart = oldLines[0]?.oldLine ?? 1;
    const newStart = newLines[0]?.newLine ?? 1;
    return {
      id: `hunk-${index + 1}`,
      oldStart,
      oldCount: oldLines.length,
      newStart,
      newCount: newLines.length,
      header: `@@ -${oldStart},${oldLines.length} +${newStart},${newLines.length} @@`,
      lines,
    };
  });
}

function emitHunkLines(
  lines: DiffHunkLine[],
  applyHunk: boolean,
  output: string[],
  cursor: number,
): number {
  let nextCursor = cursor;
  for (const line of lines) {
    if (line.kind === "context") {
      output.push(line.text);
      nextCursor++;
    } else if (line.kind === "del") {
      if (!applyHunk) output.push(line.text);
      nextCursor++;
    } else if (applyHunk) {
      output.push(line.text);
    }
  }
  return nextCursor;
}

export function applySelectedHunks(
  baseContent: string,
  targetContent: string,
  selectedHunkIds: Set<string>,
): string {
  const hunks = buildDiffHunks(baseContent, targetContent, 2);
  if (hunks.length === 0) return baseContent;
  const baseLines = splitLines(baseContent);
  const output: string[] = [];
  let cursor = 1;

  for (const hunk of hunks) {
    while (cursor < hunk.oldStart && cursor <= baseLines.length) {
      output.push(baseLines[cursor - 1] ?? "");
      cursor++;
    }
    cursor = emitHunkLines(hunk.lines, selectedHunkIds.has(hunk.id), output, cursor);
  }
  while (cursor <= baseLines.length) {
    output.push(baseLines[cursor - 1] ?? "");
    cursor++;
  }
  return output.length > 0 ? `${output.join("\n")}\n` : "";
}

export function formatWordDiff(oldContent: string, newContent: string): string[] {
  const ops = diffLines(oldContent, newContent);
  const result: string[] = [];
  let i = 0;
  while (i < ops.length) {
    const curr = ops[i];
    const next = ops[i + 1];
    if (curr?.kind === "del" && next?.kind === "add") {
      result.push(`[-${curr.text}-]{+${next.text}+}`);
      i += 2;
      continue;
    }
    if (curr?.kind === "del") result.push(`[-${curr.text}-]`);
    else if (curr?.kind === "add") result.push(`{+${curr.text}+}`);
    else if (curr) result.push(curr.text);
    i++;
  }
  return result;
}

export interface ThreeWayMergeResult {
  merged: string;
  hasConflict: boolean;
}

export function renderConflictBlock(
  ours: string,
  theirs: string,
  base: string | null,
  oursLabel: string,
  theirsLabel: string,
  conflictStyle: string,
): string {
  const cleanOurs = ours.endsWith("\n") || ours === "" ? ours : `${ours}\n`;
  const cleanTheirs = theirs.endsWith("\n") || theirs === "" ? theirs : `${theirs}\n`;
  if ((conflictStyle === "diff3" || conflictStyle === "zdiff3") && base !== null) {
    const cleanBase = base.endsWith("\n") || base === "" ? base : `${base}\n`;
    return `<<<<<<< ${oursLabel}\n${cleanOurs}||||||| base\n${cleanBase}=======\n${cleanTheirs}>>>>>>> ${theirsLabel}\n`;
  }
  return `<<<<<<< ${oursLabel}\n${cleanOurs}=======\n${cleanTheirs}>>>>>>> ${theirsLabel}\n`;
}

function tryLinewiseMerge(
  baseLines: string[],
  oursLines: string[],
  theirsLines: string[],
): string | null {
  if (baseLines.length !== oursLines.length || baseLines.length !== theirsLines.length) return null;
  const mergedLines: string[] = [];
  for (let i = 0; i < baseLines.length; i++) {
    const b = baseLines[i] ?? "";
    const o = oursLines[i] ?? "";
    const t = theirsLines[i] ?? "";
    if (o === t || t === b) mergedLines.push(o);
    else if (o === b) mergedLines.push(t);
    else return null;
  }
  return mergedLines.length > 0 ? `${mergedLines.join("\n")}\n` : "";
}

export function mergeFileThreeWay(
  base: string | null,
  ours: string | null,
  theirs: string | null,
  oursLabel: string,
  theirsLabel: string,
  options?: { strategyOption?: "ours" | "theirs"; conflictStyle?: string },
): ThreeWayMergeResult {
  if (ours === theirs || theirs === base || options?.strategyOption === "ours") {
    return { merged: ours ?? "", hasConflict: false };
  }
  if (ours === base || options?.strategyOption === "theirs") {
    return { merged: theirs ?? "", hasConflict: false };
  }
  if (base !== null) {
    const merged = tryLinewiseMerge(
      splitLines(base),
      splitLines(ours ?? ""),
      splitLines(theirs ?? ""),
    );
    if (merged !== null) return { merged, hasConflict: false };
  }
  return {
    merged: renderConflictBlock(
      ours ?? "",
      theirs ?? "",
      base,
      oursLabel,
      theirsLabel,
      options?.conflictStyle ?? "merge",
    ),
    hasConflict: true,
  };
}
