export const FLAP_PRESETS: {
  warm: Record<string, unknown>;
  crisp: Record<string, unknown>;
  soft: Record<string, unknown>;
};

export function hashSeed(...parts: Array<string | number>): number;

export class PaperSound {
  constructor(voicing?: Record<string, unknown>);
  unlock(): void;
  flap(opts?: {
    size?: number;
    up?: boolean;
    pan?: number;
    distance?: number;
    seed?: number;
    key?: string;
  }): void;
  step(opts?: { surface?: string; foot?: number; pan?: number }): void;
}
