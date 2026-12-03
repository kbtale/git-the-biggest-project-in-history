export type SfxKind = "commit" | "error" | "conflict" | "victory" | "step";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof globalThis.window === "undefined") return null;
  const Ctor =
    globalThis.AudioContext ??
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime + startOffset;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSfx(kind: SfxKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
  try {
    if (kind === "commit") {
      playTone(ctx, 523.25, 0, 0.09, "triangle", 0.06);
      playTone(ctx, 659.25, 0.06, 0.12, "triangle", 0.05);
    } else if (kind === "error") {
      playTone(ctx, 180, 0, 0.14, "sawtooth", 0.045);
    } else if (kind === "conflict") {
      playTone(ctx, 310, 0, 0.11, "square", 0.04);
      playTone(ctx, 233, 0.11, 0.15, "square", 0.04);
    } else if (kind === "victory") {
      playTone(ctx, 523.25, 0, 0.12, "triangle", 0.06);
      playTone(ctx, 659.25, 0.08, 0.12, "triangle", 0.06);
      playTone(ctx, 783.99, 0.16, 0.18, "triangle", 0.07);
      playTone(ctx, 1046.5, 0.24, 0.28, "sine", 0.06);
    } else {
      playTone(ctx, 420, 0, 0.04, "sine", 0.025);
    }
  } catch {
    return;
  }
}
