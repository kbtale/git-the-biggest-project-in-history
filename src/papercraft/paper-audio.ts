import { FLAP_PRESETS, hashSeed, PaperSound } from "./kit/paper-sound.js";

let soundInstance: PaperSound | null = null;
let clickCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getPaperSound(): PaperSound | null {
  if (typeof window === "undefined") return null;
  if (!soundInstance) {
    try {
      soundInstance = new PaperSound({
        ...FLAP_PRESETS.soft,
        gain: 0.045,
      });
    } catch {
      return null;
    }
  }
  return soundInstance;
}

function getClickContext(): AudioContext | null {
  if (typeof globalThis.window === "undefined") return null;
  const Ctor =
    globalThis.AudioContext ??
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!clickCtx) {
    try {
      clickCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return clickCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const len = Math.max(64, Math.floor(ctx.sampleRate * 0.025));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let s = 0x51a7f231;
  for (let i = 0; i < len; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    const white = (s | 0) / 2147483648;
    const env = Math.exp(-i / (ctx.sampleRate * 0.0028));
    data[i] = white * env;
  }
  noiseBuffer = buf;
  return buf;
}

export function unlockPaperAudio(): void {
  const sfx = getPaperSound();
  try {
    sfx?.unlock();
  } catch {
    return;
  }
  const ctx = getClickContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume();
  }
}

export function playPaperClick(
  enabled: boolean,
  opts: { pitch?: number; gain?: number } = {},
): void {
  if (!enabled) return;
  const ctx = getClickContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
  try {
    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;
    const pitch = (opts.pitch ?? 1) * jitter;
    const peak = opts.gain ?? 0.065;

    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    src.playbackRate.setValueAtTime(pitch, now);

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(1900 * pitch, now);

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(3200 * pitch, now);
    bp.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.02);

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1650 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(680 * pitch, now + 0.009);
    oscGain.gain.setValueAtTime(peak * 0.45, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.01);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.012);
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
      size: opts.size ?? 0.35,
      up: opts.up ?? true,
      pan: opts.pan ?? 0,
      distance: 0.4,
      seed: hashSeed(key),
      key,
    });
  } catch {
    return;
  }
}
