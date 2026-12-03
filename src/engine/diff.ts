import type { DiffHunk, DiffHunkLine } from "./types";

export interface LineDiffOp {
  kind: "context" | "add" | "del";
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export function splitLines(content: string): string[] {
  if (content === "") {
    return [];
  }
  const normalized = content.replaceAll("\r\n", "\n");
  const lines = normalized.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

export function diffLines(oldContent: string, newContent: string): LineDiffOp[] {
  const a = splitLines(oldContent);
  const b = splitLines(newContent);
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    if (!row || !nextRow) continue;
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const ops: LineDiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ kind: "context", text: a[i] ?? "", oldLine: i + 1, newLine: j + 1 });
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      ops.push({ kind: "del", text: a[i] ?? "", oldLine: i + 1, newLine: null });
      i++;
    } else {
      ops.push({ kind: "add", text: b[j] ?? "", oldLine: null, newLine: j + 1 });
      j++;
    }
  }
  while (i < m) {
    ops.push({ kind: "del", text: a[i] ?? "", oldLine: i + 1, newLine: null });
    i++;
  }
  while (j < n) {
    ops.push({ kind: "add", text: b[j] ?? "", oldLine: null, newLine: j + 1 });
    j++;
  }
  return ops;
}

export function buildDiffHunks(
  oldContent: string,
  newContent: string,
  contextLines = 2,
): DiffHunk[] {
  const ops = diffLines(oldContent, newContent);
  const changeIndices: number[] = [];
  for (let idx = 0; idx < ops.length; idx++) {
    if (ops[idx]?.kind !== "context") {
      changeIndices.push(idx);
    }
  }
  if (changeIndices.length === 0) {
    return [];
  }

  const ranges: Array<[number, number]> = [];
  for (const idx of changeIndices) {
    const start = Math.max(0, idx - contextLines);
    const end = Math.min(ops.length - 1, idx + contextLines);
    const prev = ranges[ranges.length - 1];
    if (prev && start <= prev[1] + 1) {
      prev[1] = Math.max(prev[1], end);
    } else {
      ranges.push([start, end]);
    }
  }

  return ranges.map(([start, end], index) => {
    const slice = ops.slice(start, end + 1);
    const lines: DiffHunkLine[] = slice.map((op) => ({ kind: op.kind, text: op.text }));
    const oldLines = slice.filter((op) => op.kind !== "add");
    const newLines = slice.filter((op) => op.kind !== "del");
    const oldStart = oldLines[0]?.oldLine ?? 1;
    const newStart = newLines[0]?.newLine ?? 1;
    const oldCount = oldLines.length;
    const newCount = newLines.length;
    return {
      id: `hunk-${index + 1}`,
      oldStart,
      oldCount,
      newStart,
      newCount,
      header: `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`,
      lines,
    };
  });
}

export function applySelectedHunks(
  baseContent: string,
  targetContent: string,
  selectedHunkIds: Set<string>,
): string {
  const hunks = buildDiffHunks(baseContent, targetContent, 2);
  if (hunks.length === 0) {
    return baseContent;
  }
  const baseLines = splitLines(baseContent);
  const output: string[] = [];
  let cursor = 1;

  for (const hunk of hunks) {
    while (cursor < hunk.oldStart && cursor <= baseLines.length) {
      output.push(baseLines[cursor - 1] ?? "");
      cursor++;
    }
    const applyHunk = selectedHunkIds.has(hunk.id);
    for (const line of hunk.lines) {
      if (line.kind === "context") {
        output.push(line.text);
        cursor++;
      } else if (line.kind === "del") {
        if (!applyHunk) {
          output.push(line.text);
        }
        cursor++;
      } else if (line.kind === "add") {
        if (applyHunk) {
          output.push(line.text);
        }
      }
    }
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
    if (curr && next && curr.kind === "del" && next.kind === "add") {
      result.push(`[-${curr.text}-]{+${next.text}+}`);
      i += 2;
      continue;
    }
    if (curr?.kind === "del") {
      result.push(`[-${curr.text}-]`);
    } else if (curr?.kind === "add") {
      result.push(`{+${curr.text}+}`);
    } else if (curr) {
      result.push(curr.text);
    }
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

export function mergeFileThreeWay(
  base: string | null,
  ours: string | null,
  theirs: string | null,
  oursLabel: string,
  theirsLabel: string,
  options?: {
    strategyOption?: "ours" | "theirs";
    conflictStyle?: string;
  },
): ThreeWayMergeResult {
  if (ours === theirs) {
    return { merged: ours ?? "", hasConflict: false };
  }
  if (ours === base) {
    return { merged: theirs ?? "", hasConflict: false };
  }
  if (theirs === base) {
    return { merged: ours ?? "", hasConflict: false };
  }

  if (options?.strategyOption === "ours") {
    return { merged: ours ?? "", hasConflict: false };
  }
  if (options?.strategyOption === "theirs") {
    return { merged: theirs ?? "", hasConflict: false };
  }

  const baseLines = splitLines(base ?? "");
  const oursLines = splitLines(ours ?? "");
  const theirsLines = splitLines(theirs ?? "");

  if (
    base !== null &&
    baseLines.length === oursLines.length &&
    baseLines.length === theirsLines.length
  ) {
    const mergedLines: string[] = [];
    let conflicted = false;
    for (let i = 0; i < baseLines.length; i++) {
      const bLine = baseLines[i] ?? "";
      const oLine = oursLines[i] ?? "";
      const tLine = theirsLines[i] ?? "";
      if (oLine === tLine) {
        mergedLines.push(oLine);
      } else if (oLine === bLine) {
        mergedLines.push(tLine);
      } else if (tLine === bLine) {
        mergedLines.push(oLine);
      } else {
        conflicted = true;
        break;
      }
    }
    if (!conflicted) {
      return {
        merged: mergedLines.length > 0 ? `${mergedLines.join("\n")}\n` : "",
        hasConflict: false,
      };
    }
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
