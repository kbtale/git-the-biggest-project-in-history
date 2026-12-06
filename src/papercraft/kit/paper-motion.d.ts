export class FlapSpring {
  p: number;
  constructor(opts?: { p?: number; size?: number });
  set(open: number): void;
  reset(p?: number): void;
  step(dt: number): number;
}

export function windSway(
  t: number,
  x: number,
  z: number,
  opts?: { heroHeight?: number; amp?: number; freq?: number },
): number;
