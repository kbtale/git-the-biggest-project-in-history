import { FLAP_PRESETS, hashSeed, PaperSound } from "../papercraft/kit/paper-sound.js";

export type ToneEffect = "commit" | "error" | "conflict" | "victory";

let paperSfx: PaperSound | null = null;
let sharedCtx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

function getPaperSound(): PaperSound | null {
  if (typeof window === "undefined") return null;
  if (!paperSfx) {
    try {
      paperSfx = new PaperSound({ ...FLAP_PRESETS.soft, gain: 0.045 });
    } catch {
      return null;
    }
  }
  return paperSfx;
}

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
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

function getClickNoise(ctx: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const len = Math.max(64, Math.floor(ctx.sampleRate * 0.025));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let s = 0x51a7f231;
  for (let i = 0; i < len; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    data[i] = ((s | 0) / 2147483648) * Math.exp(-i / (ctx.sampleRate * 0.0028));
  }
  noiseBuf = buf;
  return buf;
}

const TONE_SEQUENCES: Record<
  ToneEffect,
  ReadonlyArray<
    readonly [freq: number, offset: number, dur: number, type: OscillatorType, gain: number]
  >
> = {
  commit: [
    [523.25, 0, 0.09, "triangle", 0.06],
    [659.25, 0.06, 0.12, "triangle", 0.05],
  ],
  error: [[180, 0, 0.14, "sawtooth", 0.045]],
  conflict: [
    [310, 0, 0.11, "square", 0.04],
    [233, 0.11, 0.15, "square", 0.04],
  ],
  victory: [
    [523.25, 0, 0.12, "triangle", 0.06],
    [659.25, 0.08, 0.12, "triangle", 0.06],
    [783.99, 0.16, 0.18, "triangle", 0.07],
    [1046.5, 0.24, 0.28, "sine", 0.06],
  ],
};

export function unlockAudio(): void {
  try {
    getPaperSound()?.unlock();
  } catch {
    return;
  }
  getAudioContext();
}

export function playToneEffect(kind: ToneEffect, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    for (const [freq, offset, dur, type, peak] of TONE_SEQUENCES[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime + offset;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  } catch {
    return;
  }
}

export function playPaperClick(enabled: boolean, pitch = 1, gainPeak = 0.06): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const rate = pitch * (0.96 + Math.random() * 0.08);
    const src = ctx.createBufferSource();
    src.buffer = getClickNoise(ctx);
    src.playbackRate.setValueAtTime(rate, now);

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(1900 * rate, now);

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(3200 * rate, now);
    bp.Q.setValueAtTime(1.4, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainPeak, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.02);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1650 * rate, now);
    osc.frequency.exponentialRampToValueAtTime(680 * rate, now + 0.009);
    og.gain.setValueAtTime(gainPeak * 0.45, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.01);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.012);
  } catch {
    return;
  }
}

export function playRoomFlap(enabled: boolean, key: string): void {
  if (!enabled) return;
  const sfx = getPaperSound();
  if (!sfx) return;
  try {
    sfx.unlock();
    sfx.flap({ size: 0.4, up: true, pan: 0, distance: 0.4, seed: hashSeed(key), key });
  } catch {
    return;
  }
}

export function playStampThud(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.085);
    og.gain.setValueAtTime(0.11, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    const src = ctx.createBufferSource();
    src.buffer = getClickNoise(ctx);
    src.playbackRate.setValueAtTime(0.42, now);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(720, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.08, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.06);
  } catch {
    return;
  }
}

let lastKeyTickMs = 0;

export function playKeyTick(enabled: boolean): void {
  if (!enabled) return;
  const perfNow = performance.now();
  if (perfNow - lastKeyTickMs < 28) return;
  lastKeyTickMs = perfNow;
  playPaperClick(true, 1.48, 0.022);
}
