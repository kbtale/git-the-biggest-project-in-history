import * as THREE from "three";
import type { BackdropId, CharacterId, CharacterPose } from "../vn/types";
import {
  fillLeaf,
  mix,
  type PaintFn,
  type Point2,
  type PrintContext,
  rgba,
  rng,
  roughen,
  shade,
  shape,
} from "./kit/paperkit-2d.js";
import {
  crossCard,
  extrudedLayerStack,
  makeCard,
  type PaperTextures,
  paperMaterial,
  prismFold,
} from "./kit/paperkit-3d.js";
import type { HotspotMarkerStyle } from "./room-layouts";

export const HEAVIG_PALETTE = {
  stock: "#f5eddc",
  page: "#efe3cc",
  core: "#fbf6ea",
  ink: "#3d2c22",
  teal: "#4b767b",
  tealDeep: "#365861",
  ochre: "#d39c44",
  wood: "#8f5c3e",
  woodLight: "#b47c54",
  terracotta: "#b7553b",
  moss: "#6a7f4f",
  mossLight: "#8a9d67",
  plum: "#6d5678",
  slate: "#596a7a",
  amberGlow: "#f7c45f",
  creamSign: "#efe5cf",
} as const;

const P = HEAVIG_PALETTE;

interface FloorSpec {
  light: string;
  dark: string;
  accent: string;
  bg: string;
  tiles?: number;
  rug?: boolean;
  puddles?: boolean;
}

const DEFAULT_BG = mix("#dcd5c3", P.page, 0.35);

const FLOOR_SPECS: Record<BackdropId, FloorSpec> = {
  lobby: { light: "#dfd7c4", dark: "#cbc3af", accent: P.teal, bg: DEFAULT_BG, tiles: 12 },
  "sub-basement": { light: "#d6d1c2", dark: "#c3beae", accent: "#cf9b42", bg: DEFAULT_BG },
  boardroom: { light: "#dcc8ab", dark: "#c6ad8b", accent: "#9e4c38", bg: "#d6c2a4", rug: true },
  "server-vault": { light: "#cfd5d0", dark: "#b9c2bc", accent: P.teal, bg: "#c8d0cb" },
  "keynote-stage": { light: "#d8c9b0", dark: "#c3b193", accent: "#c78e3b", bg: DEFAULT_BG },
  "airport-feed": { light: "#d5d3cc", dark: "#c1beb4", accent: P.plum, bg: DEFAULT_BG, tiles: 12 },
  "rooftop-rain": {
    light: "#bfc6c8",
    dark: "#aab3b8",
    accent: P.teal,
    bg: "#b7c1c5",
    puddles: true,
  },
  "senate-chamber": {
    light: "#d8cbb8",
    dark: "#c2b09a",
    accent: "#8c4347",
    bg: "#d0c1ad",
    rug: true,
  },
};

function poly(...nums: number[]): Point2[] {
  const pts: Point2[] = [];
  for (let i = 0; i < nums.length; i += 2) {
    pts.push([nums[i] ?? 0, nums[i + 1] ?? 0]);
  }
  return pts;
}

function snapBase(pts: Point2[], eps = 0.02): Point2[] {
  return pts.map(([x, y]) => [x, y < eps ? 0 : y]);
}

function cutRect(w: number, h: number, seed: number, amp = 0.012): Point2[] {
  return snapBase(
    roughen(shape.rect(w, h), rng(seed), { amp: Math.min(w, h) * amp, step: 0.14, keepBase: true }),
  );
}

function rectFootprint(w: number, d: number): Point2[] {
  return poly(-w / 2, 0, w / 2, 0, w / 2, -d, -w / 2, -d);
}

function paintCardBase(ctx: PrintContext, base: string, accentShade = -0.14): void {
  ctx.gradient(shade(base, 0.07), shade(base, accentShade), 0.2);
  ctx.felt(0.55);
  ctx.marks("dot", { color: shade(base, -0.3), alpha: 0.14, size: 0.04, density: 0.9 });
  ctx.innerShade(P.ink, { dx: 0.02, dy: -0.025, blurPx: 9, alpha: 0.3 });
}

function rectLayer(
  ctx: PrintContext,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  depth = 0.7,
): void {
  ctx.layer(
    (g) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    },
    color,
    { depth },
  );
}

function polyLayer(ctx: PrintContext, pts: Point2[], color: string, depth = 0.7): void {
  ctx.layer(
    (g) => {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [x, y] = pts[i] ?? [0, 0];
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.fill();
    },
    color,
    { depth },
  );
}

function rackLedColor(alert: boolean, row: number): string {
  if (alert && row % 2 === 0) return P.terracotta;
  return row % 3 === 0 ? P.amberGlow : P.mossLight;
}

function drawRackRow(
  g: CanvasRenderingContext2D,
  w: number,
  y: number,
  rowH: number,
  alert: boolean,
  row: number,
): void {
  g.fillStyle = P.ink;
  for (let v = 0; v < 4; v++) {
    g.fillRect(w * 0.42 + v * w * 0.09, y + rowH * 0.34, w * 0.055, rowH * 0.3);
  }
  g.fillStyle = rackLedColor(alert, row);
  g.beginPath();
  g.arc(w * 0.26, y + rowH * 0.48, w * 0.042, 0, Math.PI * 2);
  g.fill();
}

export function buildServerRack(
  paper: PaperTextures,
  seed: number,
  opts: { w?: number; d?: number; h?: number; alert?: boolean } = {},
): THREE.Group {
  const { w = 2.8, d = 2.2, h = 6.2, alert = false } = opts;
  const rows = 6;
  const rowH = (h * 0.78) / rows;
  const front: PaintFn = (ctx) => {
    paintCardBase(ctx, P.tealDeep, -0.18);
    rectLayer(ctx, w * 0.1, h * 0.06, w * 0.8, h * 0.88, P.slate, 0.8);
    ctx.layer(
      (g) => {
        for (let i = 0; i < rows; i++) {
          g.fillStyle = i % 2 === 0 ? P.teal : shade(P.tealDeep, -0.1);
          g.fillRect(w * 0.15, h * 0.1 + i * rowH + rowH * 0.12, w * 0.7, rowH * 0.74);
        }
      },
      P.teal,
      { depth: 0.65 },
    );
    ctx.draw((g) => {
      for (let i = 0; i < rows; i++) drawRackRow(g, w, h * 0.1 + i * rowH, rowH, alert, i);
    });
    ctx.glow((gc) => {
      for (let i = 0; i < rows; i++) {
        if (i % 2 !== 0 && !alert) continue;
        gc.beginPath();
        gc.arc(w * 0.26, h * 0.1 + i * rowH + rowH * 0.48, w * 0.05, 0, Math.PI * 2);
        gc.fill();
      }
    });
  };
  const side: PaintFn = (ctx) => {
    paintCardBase(ctx, P.teal, -0.2);
    ctx.marks("panel", {
      color: P.ink,
      alpha: 0.24,
      size: 0.28,
      density: 0.8,
      light: rgba(P.core, 0.45),
    });
    ctx.marks("rivet", { color: P.ink, alpha: 0.36, size: 0.12, density: 0.7 });
  };
  const roof: PaintFn = (ctx) => {
    paintCardBase(ctx, P.slate, -0.14);
    rectLayer(ctx, -w * 0.32, d * 0.24, w * 0.64, d * 0.52, P.ochre, 0.7);
    ctx.marks("stripe", { color: P.ink, alpha: 0.2, size: 0.14, density: 1 });
  };
  return prismFold(rectFootprint(w, d), {
    h,
    roof: "flat",
    paper,
    seed,
    center: true,
    paints: { wall: [front, side, side, side], roof },
    print: { pxPerUnit: 46 },
  });
}

export function buildOfficeDesk(
  paper: PaperTextures,
  seed: number,
  opts: { w?: number; d?: number; h?: number; withMonitor?: boolean } = {},
): THREE.Group {
  const { w = 4.8, d = 2.4, h = 2.1, withMonitor = true } = opts;
  const front: PaintFn = (ctx) => {
    paintCardBase(ctx, P.wood, -0.18);
    ctx.layer(
      (g) => {
        g.fillStyle = P.woodLight;
        g.fillRect(w * 0.08, h * 0.12, w * 0.36, h * 0.72);
        g.fillRect(w * 0.56, h * 0.12, w * 0.36, h * 0.72);
      },
      P.woodLight,
      { depth: 0.7 },
    );
    ctx.draw((g) => {
      g.fillStyle = P.ochre;
      for (const x of [w * 0.21, w * 0.69]) {
        g.fillRect(x, h * 0.58, w * 0.1, h * 0.06);
        g.fillRect(x, h * 0.28, w * 0.1, h * 0.06);
      }
    });
  };
  const top: PaintFn = (ctx) => {
    paintCardBase(ctx, P.woodLight, -0.14);
    rectLayer(ctx, -w * 0.3, d * 0.18, w * 0.44, d * 0.58, P.teal, 0.6);
    rectLayer(ctx, w * 0.18, d * 0.24, w * 0.2, d * 0.48, P.creamSign, 0.55);
    ctx.draw((g) => {
      g.fillStyle = P.terracotta;
      g.beginPath();
      g.arc(w * 0.32, d * 0.64, 0.18, 0, Math.PI * 2);
      g.fill();
    });
  };
  const desk = prismFold(rectFootprint(w, d), {
    h,
    roof: "flat",
    paper,
    seed,
    center: true,
    paints: { wall: front, roof: top },
    print: { pxPerUnit: 46 },
  });
  if (withMonitor && desk.userData.top) {
    const monitor = makeCard(cutRect(1.85, 1.65, seed + 21, 0.015), {
      paper,
      seed: seed + 22,
      pxPerUnit: 46,
      glow: 0.45,
      glowColor: P.amberGlow,
      paint: (ctx) => {
        paintCardBase(ctx, P.creamSign, -0.14);
        rectLayer(ctx, -0.74, 0.38, 1.48, 1.06, P.tealDeep, 0.7);
        rectLayer(ctx, -0.62, 0.5, 1.24, 0.82, P.amberGlow, 0.5);
        ctx.draw((g) => {
          g.fillStyle = P.ink;
          g.fillRect(-0.5, 1.08, 0.72, 0.07);
          g.fillRect(-0.5, 0.9, 0.94, 0.07);
          g.fillRect(-0.5, 0.72, 0.54, 0.07);
          g.fillStyle = P.slate;
          g.fillRect(-0.34, 0.02, 0.68, 0.28);
        });
        ctx.glow((gc) => gc.fillRect(-0.6, 0.52, 1.2, 0.78));
      },
    });
    monitor.position.set(-0.35, 0, -0.2);
    monitor.rotation.y = 0.14;
    (desk.userData.top as THREE.Group).add(monitor);
  }
  return desk;
}

export function buildFilingCabinet(
  paper: PaperTextures,
  seed: number,
  opts: { w?: number; d?: number; h?: number; color?: string } = {},
): THREE.Group {
  const { w = 2.2, d = 2.0, h = 3.8, color = P.ochre } = opts;
  const dh = (h * 0.84) / 3;
  const front: PaintFn = (ctx) => {
    paintCardBase(ctx, color, -0.16);
    ctx.layer(
      (g) => {
        g.fillStyle = shade(color, 0.1);
        for (let i = 0; i < 3; i++)
          g.fillRect(w * 0.12, h * 0.08 + i * dh + dh * 0.08, w * 0.76, dh * 0.82);
      },
      shade(color, 0.1),
      { depth: 0.7 },
    );
    ctx.draw((g) => {
      for (let i = 0; i < 3; i++) {
        const y = h * 0.08 + i * dh;
        g.fillStyle = P.creamSign;
        g.fillRect(w * 0.32, y + dh * 0.54, w * 0.36, dh * 0.22);
        g.fillStyle = P.ink;
        g.fillRect(w * 0.38, y + dh * 0.28, w * 0.24, dh * 0.1);
      }
    });
  };
  const side: PaintFn = (ctx) => {
    paintCardBase(ctx, shade(color, -0.06), -0.2);
    ctx.marks("panel", { color: P.ink, alpha: 0.18, size: 0.35 });
  };
  const top: PaintFn = (ctx) => {
    paintCardBase(ctx, shade(color, 0.08), -0.12);
    rectLayer(ctx, -w * 0.28, d * 0.25, w * 0.56, d * 0.45, P.terracotta, 0.6);
  };
  return prismFold(rectFootprint(w, d), {
    h,
    roof: "flat",
    paper,
    seed,
    center: true,
    paints: { wall: [front, side, side, side], roof: top },
    print: { pxPerUnit: 44 },
  });
}

export function buildPottedPlant(paper: PaperTextures, seed: number, scale = 1): THREE.Group {
  const r = rng(seed);
  const crown = shape.radial(r, {
    rx: 1.55 * scale,
    ry: 1.75 * scale,
    cy: 2.65 * scale,
    lobes: 7,
    depth: 0.18,
    stalk: { w: 0.95 * scale, base: 0 },
    n: 48,
  });
  const pts = snapBase(roughen(crown, r, { amp: 0.04 * scale, step: 0.14, keepBase: true }));
  const pot = poly(
    -0.56 * scale,
    0,
    0.56 * scale,
    0,
    0.72 * scale,
    1.15 * scale,
    -0.72 * scale,
    1.15 * scale,
  );
  return crossCard(pts, {
    paper,
    seed,
    pxPerUnit: 46,
    paint: (ctx) => {
      paintCardBase(ctx, P.moss, -0.22);
      polyLayer(ctx, pot, P.terracotta, 0.9);
      rectLayer(
        ctx,
        -0.8 * scale,
        scale,
        1.6 * scale,
        0.24 * scale,
        shade(P.terracotta, 0.14),
        0.6,
      );
      ctx.layer(
        (g) => {
          const angles = [-2.2, -1.65, -1.05, -0.45, 0.2, 0.85, 1.45, 2.05, 2.65];
          for (let i = 0; i < angles.length; i++) {
            const ang = angles[i] ?? 0;
            g.fillStyle = i % 2 === 0 ? P.mossLight : shade(P.moss, -0.14);
            fillLeaf(
              g,
              Math.cos(ang) * 0.28 * scale,
              2.45 * scale + Math.sin(ang) * 0.25 * scale,
              1.15 * scale,
              ang,
              0.34,
            );
          }
        },
        P.mossLight,
        { depth: 0.75 },
      );
      ctx.layer(
        (g) => {
          g.fillStyle = P.ochre;
          for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + 0.5;
            g.beginPath();
            g.arc(
              Math.cos(ang) * 0.55 * scale,
              2.6 * scale + Math.sin(ang) * 0.5 * scale,
              0.13 * scale,
              0,
              Math.PI * 2,
            );
            g.fill();
          }
        },
        P.ochre,
        { depth: 0.5 },
      );
    },
  });
}

export function buildLampPost(paper: PaperTextures, seed: number, h = 5.4): THREE.Group {
  const pts = snapBase(
    poly(
      -0.55,
      0,
      0.55,
      0,
      0.22,
      0.45,
      0.16,
      h * 0.78,
      0.92,
      h * 0.78,
      0.62,
      h,
      -0.62,
      h,
      -0.92,
      h * 0.78,
      -0.16,
      h * 0.78,
      -0.22,
      0.45,
    ),
  );
  const shadePoly = poly(-0.84, h * 0.79, 0.84, h * 0.79, 0.56, h * 0.96, -0.56, h * 0.96);
  return crossCard(pts, {
    paper,
    seed,
    pxPerUnit: 44,
    glow: 0.7,
    glowColor: P.amberGlow,
    paint: (ctx) => {
      paintCardBase(ctx, P.ink, -0.1);
      rectLayer(ctx, -0.45, 0, 0.9, 0.35, P.ochre, 0.6);
      polyLayer(ctx, shadePoly, P.amberGlow, 0.8);
      ctx.glow((gc) => {
        gc.beginPath();
        gc.moveTo(-0.76, h * 0.8);
        gc.lineTo(0.76, h * 0.8);
        gc.lineTo(0.5, h * 0.94);
        gc.lineTo(-0.5, h * 0.94);
        gc.closePath();
        gc.fill();
      });
    },
  });
}

export function buildNoticeBoard(
  paper: PaperTextures,
  seed: number,
  headline: string,
  subline: string,
  opts: { w?: number; h?: number; accent?: string } = {},
): THREE.Mesh {
  const { w = 7.4, h = 4.6, accent = P.teal } = opts;
  return makeCard(cutRect(w, h, seed, 0.01), {
    paper,
    seed,
    pxPerUnit: 54,
    paint: (ctx) => {
      paintCardBase(ctx, P.wood, -0.18);
      rectLayer(ctx, -w * 0.44, h * 0.1, w * 0.88, h * 0.8, P.creamSign, 0.85);
      rectLayer(ctx, -w * 0.44, h * 0.72, w * 0.88, h * 0.18, accent, 0.6);
      ctx.draw((g) => {
        g.save();
        g.scale(1, -1);
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = P.core;
        g.font = `700 ${h * 0.072}px Georgia, serif`;
        g.fillText(headline, 0, -h * 0.81);
        g.fillStyle = P.ink;
        g.font = `700 ${h * 0.09}px Georgia, serif`;
        g.fillText(subline, 0, -h * 0.48);
        g.fillStyle = P.terracotta;
        g.fillRect(-w * 0.34, -h * 0.3, w * 0.22, h * 0.12);
        g.fillStyle = P.ochre;
        g.fillRect(w * 0.1, -h * 0.32, w * 0.24, h * 0.14);
        g.restore();
      });
    },
  });
}

export function buildWallPartition(
  paper: PaperTextures,
  seed: number,
  opts: { w?: number; h?: number; color?: string; windows?: boolean } = {},
): THREE.Mesh {
  const { w = 11, h = 7.4, color = "#d5cbb6", windows = false } = opts;
  return makeCard(cutRect(w, h, seed, 0.008), {
    paper,
    seed,
    pxPerUnit: 40,
    glow: 0.36,
    glowColor: P.amberGlow,
    paint: (ctx) => {
      paintCardBase(ctx, color, -0.14);
      rectLayer(ctx, -w * 0.5, 0, w, h * 0.18, P.wood, 0.8);
      if (!windows) {
        ctx.marks("panel", { color: P.ink, alpha: 0.16, size: 0.24, density: 0.85 });
        return;
      }
      const ww = (w * 0.72) / 3;
      const paintRow = (inset: number, y: number, rh: number, c: string, depth: number) => {
        ctx.layer(
          (g) => {
            g.fillStyle = c;
            for (let i = 0; i < 3; i++)
              g.fillRect(-w * 0.36 + i * ww + ww * inset, y, ww * (1 - inset * 2), rh);
          },
          c,
          { depth },
        );
      };
      paintRow(0.08, h * 0.34, h * 0.5, P.tealDeep, 0.7);
      paintRow(0.14, h * 0.39, h * 0.4, P.amberGlow, 0.5);
      ctx.draw((g) => {
        g.fillStyle = P.ink;
        for (let i = 0; i < 3; i++)
          g.fillRect(-w * 0.36 + i * ww + ww * 0.5 - 0.08, h * 0.36, 0.16, h * 0.46);
        g.fillRect(-w * 0.36, h * 0.58, w * 0.72, 0.16);
      });
      ctx.glow((gc) => {
        for (let i = 0; i < 3; i++)
          gc.fillRect(-w * 0.36 + i * ww + ww * 0.16, h * 0.4, ww * 0.68, h * 0.36);
      });
    },
  });
}

interface HumanStyle {
  coat: string;
  shirt: string;
  accent: string;
  hair: string;
  skin: string;
  eyewear?: "glasses" | "shades";
  prop?: "mug" | "tie" | "gavel";
}

const HUMAN_STYLES: Record<Exclude<CharacterId, "gate">, HumanStyle> = {
  maren: {
    coat: P.moss,
    shirt: P.creamSign,
    accent: P.ochre,
    hair: "#3c2820",
    skin: "#eac8a6",
    eyewear: "glasses",
    prop: "mug",
  },
  trevor: {
    coat: P.tealDeep,
    shirt: P.core,
    accent: P.terracotta,
    hair: "#5a4231",
    skin: "#ecc7a3",
    prop: "tie",
  },
  gavin: {
    coat: P.plum,
    shirt: P.ochre,
    accent: P.teal,
    hair: "#4d3629",
    skin: "#e8c4a0",
    eyewear: "shades",
  },
  senator: {
    coat: "#5c353a",
    shirt: P.core,
    accent: P.ochre,
    hair: "#b9b3a8",
    skin: "#e9c6a4",
    eyewear: "glasses",
    prop: "gavel",
  },
};

function drawCharacterProp(ctx: PrintContext, cfg: HumanStyle, h: number): void {
  if (cfg.prop === "tie") {
    polyLayer(
      ctx,
      poly(-0.14, h * 0.68, 0.14, h * 0.68, 0.22, h * 0.42, 0, h * 0.34, -0.22, h * 0.42),
      cfg.accent,
      0.55,
    );
  } else if (cfg.prop === "mug") {
    rectLayer(ctx, 0.58, h * 0.4, 0.56, 0.64, P.ochre, 0.65);
    ctx.draw((g) => {
      g.strokeStyle = P.ink;
      g.lineWidth = 0.08;
      g.beginPath();
      g.arc(1.14, h * 0.4 + 0.32, 0.16, -Math.PI * 0.5, Math.PI * 0.5);
      g.stroke();
    });
  } else if (cfg.prop === "gavel") {
    rectLayer(ctx, -1.12, h * 0.42, 0.72, 0.3, P.wood, 0.6);
  }
}

function drawCharacterFace(
  g: CanvasRenderingContext2D,
  cfg: HumanStyle,
  pose: CharacterPose,
  h: number,
): void {
  g.fillStyle = rgba(P.terracotta, 0.28);
  g.beginPath();
  g.arc(-0.34, h * 0.77, 0.12, 0, Math.PI * 2);
  g.arc(0.34, h * 0.77, 0.12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = P.ink;
  g.strokeStyle = P.ink;
  g.lineCap = "round";
  if (cfg.eyewear === "shades") {
    g.beginPath();
    g.arc(-0.24, h * 0.83, 0.2, 0, Math.PI * 2);
    g.arc(0.24, h * 0.83, 0.2, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 0.08;
    g.beginPath();
    g.moveTo(-0.08, h * 0.83);
    g.lineTo(0.08, h * 0.83);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(-0.22, h * 0.83, 0.085, 0, Math.PI * 2);
    g.arc(0.22, h * 0.83, 0.085, 0, Math.PI * 2);
    g.fill();
    if (cfg.eyewear === "glasses") {
      g.lineWidth = 0.065;
      g.strokeRect(-0.42, h * 0.79, 0.36, 0.16);
      g.strokeRect(0.06, h * 0.79, 0.36, 0.16);
      g.beginPath();
      g.moveTo(-0.06, h * 0.85);
      g.lineTo(0.06, h * 0.85);
      g.stroke();
    }
  }
  g.lineWidth = 0.075;
  g.beginPath();
  if (pose === "annoyed" || pose === "ominous") {
    g.moveTo(-0.36, h * 0.92);
    g.lineTo(-0.1, h * 0.89);
    g.moveTo(0.36, h * 0.92);
    g.lineTo(0.1, h * 0.89);
    g.moveTo(-0.16, h * 0.72);
    g.lineTo(0.16, h * 0.72);
  } else if (pose === "panicked") {
    g.ellipse(0, h * 0.72, 0.14, 0.11, 0, 0, Math.PI * 2);
  } else {
    g.arc(0, h * 0.75, 0.18, Math.PI * 1.15, Math.PI * 1.85);
  }
  g.stroke();
}

function buildGateStandee(pose: CharacterPose, paper: PaperTextures, seed: number): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(
    makeCard(cutRect(1.2, 1.35, seed + 2, 0.015), {
      paper,
      seed: seed + 3,
      pxPerUnit: 40,
      paint: (ctx) => {
        paintCardBase(ctx, P.tealDeep, -0.18);
        rectLayer(ctx, -0.36, 0.14, 0.72, 0.95, P.ochre, 0.5);
      },
    }),
  );
  const stack = extrudedLayerStack(poly(0, -2.25, 1.95, 0, 0, 2.25, -1.95, 0), {
    scale: 1,
    paper,
    seed,
    bevel: 0.02,
    layers: [
      { depth: 0.11, color: P.tealDeep, z: 0, scale: 1 },
      { depth: 0.11, color: P.ochre, z: 0.15, scale: 0.76 },
      { depth: 0.11, color: pose === "glitched" ? P.terracotta : P.creamSign, z: 0.3, scale: 0.5 },
      { depth: 0.11, color: P.ink, z: 0.45, scale: 0.22 },
    ],
  });
  stack.position.set(0, 3.35, 0.08);
  wrapper.add(stack);
  wrapper.userData.follow = (p: number) => {
    (stack.userData.follow as ((v: number) => void) | undefined)?.(p);
  };
  return wrapper;
}

export function buildCharacterStandee(
  id: CharacterId,
  pose: CharacterPose,
  paper: PaperTextures,
  seed: number,
): THREE.Object3D {
  if (id === "gate") return buildGateStandee(pose, paper, seed);
  const hw = 1.55;
  const h = 5.4;
  const outline = poly(
    -hw * 0.56,
    0,
    hw * 0.56,
    0,
    hw * 0.64,
    h * 0.3,
    hw * 0.86,
    h * 0.48,
    hw * 0.78,
    h * 0.64,
    hw * 0.44,
    h * 0.71,
    hw * 0.54,
    h * 0.85,
    hw * 0.38,
    h * 0.97,
    0,
    h,
    -hw * 0.38,
    h * 0.97,
    -hw * 0.54,
    h * 0.85,
    -hw * 0.44,
    h * 0.71,
    -hw * 0.78,
    h * 0.64,
    -hw * 0.86,
    h * 0.48,
    -hw * 0.64,
    h * 0.3,
  );
  const pts = snapBase(roughen(outline, rng(seed), { amp: 0.03, step: 0.16, keepBase: true }));
  const cfg = HUMAN_STYLES[id];
  const torso = poly(
    -1.05,
    h * 0.28,
    1.05,
    h * 0.28,
    1.22,
    h * 0.56,
    0.76,
    h * 0.71,
    -0.76,
    h * 0.71,
    -1.22,
    h * 0.56,
  );
  const collar = poly(-0.46, h * 0.72, 0.46, h * 0.72, 0, h * 0.46);
  return makeCard(pts, {
    paper,
    seed,
    pxPerUnit: 52,
    back: "mirror",
    thickness: 0.11,
    edgeWidth: 0.075,
    paint: (ctx) => {
      paintCardBase(ctx, cfg.coat, -0.14);
      ctx.layer(
        (g) => {
          g.fillStyle = shade(cfg.coat, -0.24);
          g.fillRect(-0.78, 0, 0.62, h * 0.32);
          g.fillRect(0.16, 0, 0.62, h * 0.32);
        },
        shade(cfg.coat, -0.24),
        { depth: 0.65 },
      );
      polyLayer(ctx, torso, cfg.coat, 0.8);
      polyLayer(ctx, collar, cfg.shirt, 0.6);
      drawCharacterProp(ctx, cfg, h);
      ctx.layer(
        (g) => {
          g.fillStyle = cfg.hair;
          g.beginPath();
          g.arc(0, h * 0.84, 0.88, 0, Math.PI * 2);
          g.fill();
        },
        cfg.hair,
        { depth: 0.85 },
      );
      ctx.layer(
        (g) => {
          g.fillStyle = cfg.skin;
          g.beginPath();
          g.ellipse(0, h * 0.82, 0.64, 0.68, 0, 0, Math.PI * 2);
          g.fill();
        },
        cfg.skin,
        { depth: 0.75 },
      );
      ctx.layer(
        (g) => {
          g.fillStyle = cfg.hair;
          g.beginPath();
          g.arc(0, h * 0.89, 0.68, 0.15, Math.PI - 0.15);
          g.fill();
        },
        cfg.hair,
        { depth: 0.6 },
      );
      ctx.draw((g) => drawCharacterFace(g, cfg, pose, h));
    },
  });
}

function drawFloorBase(
  g: CanvasRenderingContext2D,
  size: number,
  backdrop: BackdropId,
  spec: FloorSpec,
  r: () => number,
): void {
  g.fillStyle = spec.light;
  g.fillRect(0, 0, size, size);
  const tiles = spec.tiles ?? 16;
  const step = size / tiles;
  const darkAlpha = backdrop === "lobby" ? 0.55 : 0.28;
  for (let row = 0; row < tiles; row++) {
    for (let col = 0; col < tiles; col++) {
      if ((row + col) % 2 === 0) {
        g.fillStyle = rgba(spec.dark, darkAlpha);
        g.fillRect(col * step, row * step, step, step);
      }
      g.strokeStyle = rgba(P.ink, 0.14);
      g.lineWidth = 1.5;
      g.strokeRect(col * step, row * step, step, step);
    }
  }
  for (let i = 0; i < 34; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 60 + r() * 140;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, rgba(r() > 0.5 ? P.core : spec.dark, 0.16));
    gr.addColorStop(1, rgba(spec.light, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
}

function drawFloorAccents(
  g: CanvasRenderingContext2D,
  size: number,
  spec: FloorSpec,
  r: () => number,
): void {
  g.save();
  g.strokeStyle = rgba(spec.accent, 0.5);
  g.lineWidth = 18;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(size * 0.14, size * 0.92);
  g.quadraticCurveTo(size * 0.44, size * 0.62, size * 0.52, size * 0.48);
  g.quadraticCurveTo(size * 0.6, size * 0.34, size * 0.84, size * 0.14);
  g.stroke();
  g.strokeStyle = rgba(P.core, 0.55);
  g.lineWidth = 4;
  g.setLineDash([14, 12]);
  g.stroke();
  g.restore();

  if (spec.rug) {
    g.fillStyle = rgba(spec.accent, 0.42);
    g.fillRect(size * 0.28, size * 0.36, size * 0.44, size * 0.28);
    g.strokeStyle = rgba(P.core, 0.65);
    g.lineWidth = 6;
    g.strokeRect(size * 0.3, size * 0.38, size * 0.4, size * 0.24);
  }
  if (spec.puddles) {
    for (let i = 0; i < 9; i++) {
      g.fillStyle = rgba("#74919e", 0.36);
      g.beginPath();
      g.ellipse(
        size * (0.18 + r() * 0.64),
        size * (0.2 + r() * 0.6),
        34 + r() * 52,
        18 + r() * 26,
        r() * Math.PI,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
  }
}

export function createOfficeGroundTexture(
  backdrop: BackdropId,
  paper: PaperTextures,
  seed: number,
): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (!g) {
    const empty = new THREE.CanvasTexture(c);
    empty.colorSpace = THREE.SRGBColorSpace;
    return empty;
  }
  const r = rng(seed * 31 + backdrop.length * 17);
  const spec = FLOOR_SPECS[backdrop];
  drawFloorBase(g, size, backdrop, spec, r);
  drawFloorAccents(g, size, spec, r);
  g.save();
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.72;
  const pat = g.createPattern(paper.sheet, "repeat");
  if (pat) {
    g.fillStyle = pat;
    g.fillRect(0, 0, size, size);
  }
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = paper.map.anisotropy;
  return tex;
}

export function mixGroundBg(backdrop: BackdropId): string {
  return FLOOR_SPECS[backdrop].bg;
}

function drawInternDetails(ctx: PrintContext, h: number): void {
  rectLayer(ctx, -0.22, h * 0.44, 0.44, 0.56, P.core, 0.65);
  rectLayer(ctx, -0.18, h * 0.48, 0.36, 0.16, P.ochre, 0.55);
  rectLayer(ctx, 0.46, h * 0.36, 0.64, 0.48, P.tealDeep, 0.65);
  ctx.draw((g) => {
    g.strokeStyle = P.ochre;
    g.lineWidth = 0.085;
    g.beginPath();
    g.moveTo(-0.28, h * 0.7);
    g.lineTo(0, h * 0.56);
    g.lineTo(0.28, h * 0.7);
    g.stroke();
    g.fillStyle = P.ink;
    g.beginPath();
    g.arc(-0.2, h * 0.83, 0.08, 0, Math.PI * 2);
    g.arc(0.2, h * 0.83, 0.08, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = P.ink;
    g.lineWidth = 0.07;
    g.lineCap = "round";
    g.beginPath();
    g.arc(0, h * 0.75, 0.16, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  });
}

export function buildInternStandee(paper: PaperTextures, seed: number): THREE.Group {
  const wrapper = new THREE.Group();
  const baseGeo = new THREE.CylinderGeometry(0.92, 0.98, 0.09, 24);
  const baseMesh = new THREE.Mesh(
    baseGeo,
    paperMaterial({ color: P.ochre, normalMap: paper.normalMap, normalScale: 0.3 }),
  );
  baseMesh.position.y = 0.045;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  wrapper.add(baseMesh);

  const hw = 1.32;
  const h = 4.45;
  const outline = poly(
    -hw * 0.54,
    0,
    hw * 0.54,
    0,
    hw * 0.62,
    h * 0.3,
    hw * 0.84,
    h * 0.48,
    hw * 0.76,
    h * 0.64,
    hw * 0.42,
    h * 0.71,
    hw * 0.52,
    h * 0.85,
    hw * 0.36,
    h * 0.97,
    0,
    h,
    -hw * 0.36,
    h * 0.97,
    -hw * 0.52,
    h * 0.85,
    -hw * 0.42,
    h * 0.71,
    -hw * 0.76,
    h * 0.64,
    -hw * 0.84,
    h * 0.48,
    -hw * 0.62,
    h * 0.3,
  );
  const pts = snapBase(roughen(outline, rng(seed), { amp: 0.026, step: 0.15, keepBase: true }));
  const torso = poly(
    -0.88,
    h * 0.28,
    0.88,
    h * 0.28,
    1.04,
    h * 0.56,
    0.66,
    h * 0.71,
    -0.66,
    h * 0.71,
    -1.04,
    h * 0.56,
  );
  const card = makeCard(pts, {
    paper,
    seed,
    pxPerUnit: 52,
    back: "mirror",
    thickness: 0.11,
    edgeWidth: 0.08,
    paint: (ctx) => {
      paintCardBase(ctx, P.terracotta, -0.14);
      ctx.layer(
        (g) => {
          g.fillStyle = P.slate;
          g.fillRect(-0.66, 0, 0.52, h * 0.32);
          g.fillRect(0.14, 0, 0.52, h * 0.32);
        },
        P.slate,
        { depth: 0.65 },
      );
      polyLayer(ctx, torso, P.terracotta, 0.8);
      polyLayer(ctx, poly(-0.38, h * 0.72, 0.38, h * 0.72, 0, h * 0.48), P.core, 0.6);
      ctx.layer(
        (g) => {
          g.fillStyle = "#3c2820";
          g.beginPath();
          g.arc(0, h * 0.84, 0.74, 0, Math.PI * 2);
          g.fill();
        },
        "#3c2820",
        { depth: 0.85 },
      );
      ctx.layer(
        (g) => {
          g.fillStyle = "#ecc7a3";
          g.beginPath();
          g.ellipse(0, h * 0.82, 0.56, 0.58, 0, 0, Math.PI * 2);
          g.fill();
        },
        "#ecc7a3",
        { depth: 0.75 },
      );
      ctx.layer(
        (g) => {
          g.fillStyle = "#3c2820";
          g.beginPath();
          g.arc(0, h * 0.89, 0.58, 0.15, Math.PI - 0.15);
          g.fill();
        },
        "#3c2820",
        { depth: 0.6 },
      );
      drawInternDetails(ctx, h);
    },
  });
  card.position.y = 0.07;
  wrapper.add(card);
  return wrapper;
}

const MARKER_PALETTES: Record<
  HotspotMarkerStyle,
  {
    outer: string;
    inner: string;
    opacity: number;
    innerR: number;
    outerR: number;
    chevron: boolean;
  }
> = {
  objective: {
    outer: P.terracotta,
    inner: P.amberGlow,
    opacity: 0.9,
    innerR: 0.74,
    outerR: 1.02,
    chevron: true,
  },
  clue: {
    outer: P.teal,
    inner: P.creamSign,
    opacity: 0.72,
    innerR: 0.54,
    outerR: 0.74,
    chevron: false,
  },
  locked: {
    outer: P.slate,
    inner: P.creamSign,
    opacity: 0.45,
    innerR: 0.56,
    outerR: 0.78,
    chevron: false,
  },
  collected: {
    outer: P.moss,
    inner: P.creamSign,
    opacity: 0.35,
    innerR: 0.48,
    outerR: 0.66,
    chevron: false,
  },
};

export function buildHotspotMarker(style: HotspotMarkerStyle): THREE.Group {
  const cfg = MARKER_PALETTES[style];
  const group = new THREE.Group();

  const makeFloorRing = (innerR: number, outerR: number, color: string): THREE.Mesh => {
    const geo = new THREE.RingGeometry(innerR, outerR, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: cfg.opacity,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.045;
    mesh.renderOrder = 2;
    return mesh;
  };

  group.add(makeFloorRing(cfg.innerR, cfg.outerR, cfg.outer));
  group.add(makeFloorRing(0.16, cfg.chevron ? 0.36 : 0.24, cfg.inner));

  if (cfg.chevron) {
    const chevronGeo = new THREE.ConeGeometry(0.42, 0.76, 4);
    chevronGeo.rotateX(Math.PI);
    const chevronMat = new THREE.MeshBasicMaterial({ color: P.terracotta });
    const chevron = new THREE.Mesh(chevronGeo, chevronMat);
    chevron.position.y = 4.65;
    chevron.name = "chevron";
    group.add(chevron);
  }
  return group;
}
