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

export interface WalkPos {
  x: number;
  y: number;
  z: number;
}

export interface WalkRouteResult {
  reached: number;
  of: number;
  trace: Array<[number, number, number]>;
  y: number;
  on: unknown;
  stuck?: [number, number, number];
  waypoint?: number;
  blockedBy?: string;
}

export class WalkField {
  step: number;
  radius: number;
  constructor(opts?: { step?: number; radius?: number });
  add(surface: unknown): unknown;
  block(fn: (x: number, z: number) => boolean): void;
  solid(x: number, z: number, r: number, opts?: { base?: number; top?: number }): void;
  wall(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    opts?: { r?: number; base?: number; top?: number; name?: string },
  ): void;
  why(x: number, z: number, y?: number, feet?: boolean): string | null;
  surface(x: number, z: number): { y: number; on: unknown } | null;
  move(pos: WalkPos, dx: number, dz: number): boolean;
  route(
    pos: WalkPos,
    points: Array<[number, number]>,
    opts?: { speed?: number; dt?: number; maxTime?: number; near?: number },
  ): WalkRouteResult;
}
