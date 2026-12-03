export function computeShortHash(seedParts: string[]): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const payload = seedParts.join("\u001f");
  for (let i = 0; i < payload.length; i++) {
    const code = payload.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const combined =
    (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
  return combined.slice(0, 7);
}

export function computeConflictFingerprint(
  base: string | null,
  ours: string | null,
  theirs: string | null,
): string {
  const normalizedOurs = (ours ?? "").trim();
  const normalizedTheirs = (theirs ?? "").trim();
  const ordered = [normalizedOurs, normalizedTheirs].sort();
  return computeShortHash(["rerere", (base ?? "").trim(), ordered[0] ?? "", ordered[1] ?? ""]);
}
