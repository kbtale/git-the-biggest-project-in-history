import { FLAP_PRESETS, hashSeed, PaperSound } from "./kit/paper-sound.js";

let soundInstance: PaperSound | null = null;

function getPaperSound(): PaperSound | null {
  if (typeof window === "undefined") return null;
  if (!soundInstance) {
    try {
      soundInstance = new PaperSound(FLAP_PRESETS.warm);
    } catch {
      return null;
    }
  }
  return soundInstance;
}

export function unlockPaperAudio(): void {
  const sfx = getPaperSound();
  if (!sfx) return;
  try {
    sfx.unlock();
  } catch {
    return;
  }
}

export function playPaperFlap(
  enabled: boolean,
  opts: { size?: number; up?: boolean; pan?: number; key?: string } = {},
): void {
  if (!enabled) return;
  const sfx = getPaperSound();
  if (!sfx) return;
  try {
    sfx.unlock();
    const key = opts.key ?? "card";
    sfx.flap({
      size: opts.size ?? 0.45,
      up: opts.up ?? true,
      pan: opts.pan ?? 0,
      distance: 0,
      seed: hashSeed(key),
      key,
    });
  } catch {
    return;
  }
}
