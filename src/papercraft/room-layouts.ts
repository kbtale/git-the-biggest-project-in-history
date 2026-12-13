import type { BackdropId, CharacterPosition } from "../vn/types";

export type PropSpec =
  | { kind: "wall"; w: number; h: number; windows: boolean; color: string }
  | { kind: "board"; headline: string; subline: string; w: number; h: number; accent: string }
  | { kind: "desk"; w: number; d: number; h: number; withMonitor: boolean }
  | { kind: "rack"; w?: number; d?: number; h?: number }
  | { kind: "cabinet"; h?: number; color?: string }
  | { kind: "plant"; scale: number }
  | { kind: "lamp"; h?: number };

export interface PropPlacement {
  spec: PropSpec;
  x: number;
  z: number;
  seed: number;
  yaw: number;
  delay: number;
  swayAmp: number;
}

export interface BoundsXZ {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const CHARACTER_STAGE_SLOTS: Record<
  CharacterPosition,
  { targetX: number; baseYaw: number }
> = {
  left: { targetX: -5.4, baseYaw: 0.2 },
  center: { targetX: 0, baseYaw: 0 },
  right: { targetX: 5.4, baseYaw: -0.2 },
};

export const CHARACTER_STAGE_Z = {
  speaking: -0.7,
  listening: -1.6,
} as const;

const ROOM_ACCENTS = {
  tealDeep: "#365861",
  teal: "#4b767b",
  terracotta: "#b7553b",
  ochre: "#d39c44",
  plum: "#6d5678",
  slate: "#596a7a",
} as const;

function put(
  spec: PropSpec,
  x: number,
  z: number,
  seed: number,
  yaw = 0,
  delay = 0,
  swayAmp = 0,
): PropPlacement {
  return { spec, x, z, seed, yaw, delay, swayAmp };
}

const wall = (w: number, h: number, windows: boolean, color: string): PropSpec => ({
  kind: "wall",
  w,
  h,
  windows,
  color,
});
const board = (
  headline: string,
  subline: string,
  w: number,
  h: number,
  accent: string,
): PropSpec => ({ kind: "board", headline, subline, w, h, accent });
const desk = (w: number, d: number, h: number, withMonitor = true): PropSpec => ({
  kind: "desk",
  w,
  d,
  h,
  withMonitor,
});
const rack = (h?: number, w?: number, d?: number): PropSpec => ({
  kind: "rack",
  ...(w !== undefined ? { w } : {}),
  ...(d !== undefined ? { d } : {}),
  ...(h !== undefined ? { h } : {}),
});
const cabinet = (h?: number, color?: string): PropSpec => ({
  kind: "cabinet",
  ...(h !== undefined ? { h } : {}),
  ...(color !== undefined ? { color } : {}),
});
const plant = (scale: number): PropSpec => ({ kind: "plant", scale });
const lamp = (h?: number): PropSpec => ({ kind: "lamp", ...(h !== undefined ? { h } : {}) });

export const ROOM_LAYOUTS: Record<BackdropId, PropPlacement[]> = {
  lobby: [
    put(wall(10.6, 7.6, true, "#d4cbb8"), -8.4, -11.4, 101, 0.09, 0.05),
    put(wall(10.6, 7.6, true, "#d4cbb8"), 8.4, -11.4, 102, -0.09, 0.09),
    put(
      board("HEAVIG CORP", "PROJECT PROVIDENCE", 8.0, 4.7, ROOM_ACCENTS.tealDeep),
      0,
      -9.6,
      103,
      0,
      0.12,
    ),
    put(desk(5.8, 2.4, 2.2, false), 0, -6.2, 104, 0, 0.18),
    put(plant(1.1), -8.4, -6.2, 105, 0.78, 0.22, 0.025),
    put(plant(1.05), 8.4, -6.2, 106, -0.78, 0.25, 0.025),
    put(lamp(), -11.6, -4.0, 107, 0, 0.28, 0.01),
    put(lamp(), 11.6, -4.0, 108, 0, 0.3, 0.01),
  ],
  "sub-basement": [
    put(wall(10.4, 7.2, false, "#cdc6b4"), -8.4, -11.4, 201, 0.08, 0.04),
    put(wall(10.4, 7.2, false, "#cdc6b4"), 8.4, -11.4, 202, -0.08, 0.07),
    put(
      board("SUB-BASEMENT B", "00 DAYS SINCE FORCE PUSH", 8.2, 4.5, ROOM_ACCENTS.terracotta),
      0,
      -9.6,
      203,
      0,
      0.11,
    ),
    put(rack(6.2, 2.6, 2.0), -10.6, -6.6, 204, 0.2, 0.15),
    put(desk(4.6, 2.2, 2.1), -5.0, -6.2, 206, 0.08, 0.21),
    put(cabinet(3.8), 4.8, -6.2, 207, -0.1, 0.24),
    put(cabinet(3.8, ROOM_ACCENTS.teal), 7.6, -6.2, 208, -0.14, 0.27),
    put(rack(6.2, 2.6, 2.0), 10.6, -6.6, 205, -0.2, 0.18),
    put(plant(0.95), -12.0, -2.8, 209, 0.78, 0.3, 0.024),
    put(lamp(), 12.0, -3.2, 210, -0.45, 0.32, 0.01),
  ],
  boardroom: [
    put(wall(10.6, 7.6, true, "#d6cab5"), -8.4, -11.4, 301, 0.08, 0.05),
    put(wall(10.6, 7.6, true, "#d6cab5"), 8.4, -11.4, 302, -0.08, 0.08),
    put(
      board("FLOOR 42 SYNERGY", "Q4 HYPE +4200%", 7.8, 4.5, ROOM_ACCENTS.ochre),
      0,
      -9.6,
      303,
      0,
      0.12,
    ),
    put(desk(7.8, 2.8, 2.0, false), 0, -6.0, 304, 0, 0.18),
    put(plant(1.15), -9.6, -6.2, 305, 0.78, 0.22, 0.022),
    put(plant(1.1), 9.6, -6.2, 306, -0.78, 0.25, 0.022),
  ],
  "server-vault": [
    ...Array.from({ length: 6 }, (_, i) => {
      const x = -11.5 + i * 4.6;
      const z = i === 2 || i === 3 ? -9.6 : -7.2;
      return put(
        rack(i % 2 === 0 ? 6.6 : 5.8, 2.6, 2.0),
        x,
        z,
        401 + i,
        x < 0 ? 0.18 : -0.18,
        0.05 + i * 0.04,
      );
    }),
    put(desk(4.2, 2.0, 2.0), 0, -5.8, 410, 0, 0.28),
    put(lamp(), -11.6, -3.6, 411, 0, 0.32),
    put(lamp(), 11.6, -3.6, 412, 0, 0.34),
  ],
  "keynote-stage": [
    put(
      board("PROVIDENCE 365", "LIVE INVESTOR KEYNOTE", 10.8, 6.0, ROOM_ACCENTS.tealDeep),
      0,
      -9.8,
      501,
      0,
      0.08,
    ),
    put(desk(3.2, 2.0, 2.5, true), -4.6, -6.0, 502, 0.14, 0.18),
    put(lamp(6.2), -9.8, -6.4, 503, 0, 0.22),
    put(lamp(6.2), 9.8, -6.4, 504, 0, 0.24),
    put(plant(1.05), 11.2, -2.8, 505, -0.78, 0.28, 0.02),
  ],
  "airport-feed": [
    put(
      board("GATE B14 BOARDING", "FLIGHT NV-404 TO DESERT", 9.0, 4.8, ROOM_ACCENTS.plum),
      0,
      -9.6,
      601,
      0,
      0.08,
    ),
    put(cabinet(3.2, ROOM_ACCENTS.slate), -7.8, -6.4, 602, 0.18, 0.16),
    put(cabinet(2.8, ROOM_ACCENTS.terracotta), 7.8, -6.4, 603, -0.18, 0.2),
    put(lamp(), -10.8, -3.8, 604, 0, 0.24),
    put(lamp(), 10.8, -3.8, 605, 0, 0.26),
  ],
  "rooftop-rain": [
    put(rack(3.4, 4.0, 2.6), -8.8, -7.2, 701, 0.2, 0.08),
    put(rack(4.2, 3.8, 2.6), 8.8, -7.2, 702, -0.2, 0.14),
    put(lamp(6.0), -4.4, -9.2, 703, 0, 0.18),
    put(lamp(6.0), 4.4, -9.2, 704, 0, 0.22),
    put(plant(1.0), -11.6, -2.8, 705, 0.78, 0.26, 0.04),
  ],
  "senate-chamber": [
    put(wall(10.6, 7.6, false, "#c9baa6"), -8.4, -11.4, 801, 0.08, 0.05),
    put(wall(10.6, 7.6, false, "#c9baa6"), 8.4, -11.4, 802, -0.08, 0.08),
    put(
      board("SENATE OVERSIGHT", "TRANSPARENCY DECREE 23:54", 8.8, 4.8, "#7a3b42"),
      0,
      -9.6,
      803,
      0,
      0.12,
    ),
    put(desk(7.2, 2.4, 2.5, false), 0, -6.0, 804, 0, 0.18),
    put(lamp(), -10.2, -5.8, 805, 0, 0.24),
    put(lamp(), 10.2, -5.8, 806, 0, 0.26),
  ],
};

function propHalfExtents(spec: PropSpec): { hw: number; hd: number } {
  switch (spec.kind) {
    case "wall":
      return { hw: spec.w * 0.5, hd: 0.2 };
    case "board":
      return { hw: spec.w * 0.5, hd: 0.2 };
    case "desk":
      return { hw: spec.w * 0.5, hd: spec.d * 0.5 };
    case "rack":
      return { hw: (spec.w ?? 2.8) * 0.5, hd: (spec.d ?? 2.2) * 0.5 };
    case "cabinet":
      return { hw: 1.1, hd: 1.0 };
    case "plant":
      return { hw: 1.35 * spec.scale, hd: 1.35 * spec.scale };
    case "lamp":
      return { hw: 0.9, hd: 0.9 };
  }
}

export function getPropBounds(p: PropPlacement): BoundsXZ {
  const { hw, hd } = propHalfExtents(p.spec);
  const c = Math.abs(Math.cos(p.yaw));
  const s = Math.abs(Math.sin(p.yaw));
  const rx = hw * c + hd * s;
  const rz = hw * s + hd * c;
  return { minX: p.x - rx, maxX: p.x + rx, minZ: p.z - rz, maxZ: p.z + rz };
}

export function boundsOverlap(a: BoundsXZ, b: BoundsXZ, margin = 0): boolean {
  return (
    a.minX < b.maxX + margin &&
    a.maxX + margin > b.minX &&
    a.minZ < b.maxZ + margin &&
    a.maxZ + margin > b.minZ
  );
}
