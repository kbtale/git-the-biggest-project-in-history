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
  fanCard,
  makeCard,
  type PaperTextures,
  prismFold,
} from "./kit/paperkit-3d.js";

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

function snapBase(pts: Point2[], eps = 0.02): Point2[] {
  return pts.map(([x, y]) => [x, y < eps ? 0 : y]);
}

function cutRect(w: number, h: number, seed: number, amp = 0.012): Point2[] {
  return snapBase(
    roughen(shape.rect(w, h), rng(seed), {
      amp: Math.min(w, h) * amp,
      step: 0.14,
      keepBase: true,
    }),
  );
}

function rectFootprint(w: number, d: number): Point2[] {
  return [
    [-w / 2, 0],
    [w / 2, 0],
    [w / 2, -d],
    [-w / 2, -d],
  ];
}

function paintCardBase(P: PrintContext, base: string, accentShade = -0.14): void {
  P.gradient(shade(base, 0.07), shade(base, accentShade), 0.2);
  P.felt(0.55);
  P.marks("dot", { color: shade(base, -0.3), alpha: 0.14, size: 0.04, density: 0.9 });
  P.innerShade(HEAVIG_PALETTE.ink, { dx: 0.02, dy: -0.025, blurPx: 9, alpha: 0.3 });
}

export function buildServerRack(
  paper: PaperTextures,
  seed: number,
  options: { w?: number; d?: number; h?: number; res?: number; alert?: boolean } = {},
): THREE.Group {
  const w = options.w ?? 2.8;
  const d = options.d ?? 2.2;
  const h = options.h ?? 6.2;
  const pxPerUnit = options.res ?? 46;
  const alert = options.alert ?? false;

  const frontWall: PaintFn = (P) => {
    paintCardBase(P, HEAVIG_PALETTE.tealDeep, -0.18);
    P.layer(
      (g) => {
        const margin = w * 0.1;
        g.fillStyle = HEAVIG_PALETTE.slate;
        g.fillRect(margin, h * 0.06, w - margin * 2, h * 0.88);
      },
      HEAVIG_PALETTE.slate,
      { depth: 0.8 },
    );

    const rows = 6;
    const rowH = (h * 0.78) / rows;
    P.layer(
      (g) => {
        for (let i = 0; i < rows; i++) {
          const y = h * 0.1 + i * rowH;
          g.fillStyle = i % 2 === 0 ? HEAVIG_PALETTE.teal : shade(HEAVIG_PALETTE.tealDeep, -0.1);
          g.fillRect(w * 0.15, y + rowH * 0.12, w * 0.7, rowH * 0.74);
        }
      },
      HEAVIG_PALETTE.teal,
      { depth: 0.65 },
    );

    P.draw((g) => {
      g.fillStyle = HEAVIG_PALETTE.ink;
      for (let i = 0; i < rows; i++) {
        const y = h * 0.1 + i * rowH;
        for (let v = 0; v < 4; v++) {
          g.fillRect(w * 0.42 + v * w * 0.09, y + rowH * 0.34, w * 0.055, rowH * 0.3);
        }
      }
      for (let i = 0; i < rows; i++) {
        const y = h * 0.1 + i * rowH + rowH * 0.48;
        g.fillStyle =
          alert && i % 2 === 0
            ? HEAVIG_PALETTE.terracotta
            : i % 3 === 0
              ? HEAVIG_PALETTE.amberGlow
              : HEAVIG_PALETTE.mossLight;
        g.beginPath();
        g.arc(w * 0.26, y, w * 0.042, 0, Math.PI * 2);
        g.fill();
      }
    });

    P.glow((gc) => {
      for (let i = 0; i < rows; i++) {
        if (i % 2 !== 0 && !alert) continue;
        const y = h * 0.1 + i * rowH + rowH * 0.48;
        gc.beginPath();
        gc.arc(w * 0.26, y, w * 0.05, 0, Math.PI * 2);
        gc.fill();
      }
    });
  };

  const sideWall: PaintFn = (P) => {
    paintCardBase(P, HEAVIG_PALETTE.teal, -0.2);
    P.marks("panel", {
      color: HEAVIG_PALETTE.ink,
      alpha: 0.24,
      size: 0.28,
      density: 0.8,
      light: rgba(HEAVIG_PALETTE.core, 0.45),
    });
    P.marks("rivet", {
      color: HEAVIG_PALETTE.ink,
      alpha: 0.36,
      size: 0.12,
      density: 0.7,
    });
  };

  const roofPaint: PaintFn = (P) => {
    paintCardBase(P, HEAVIG_PALETTE.slate, -0.14);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.ochre;
        g.fillRect(-w * 0.32, d * 0.24, w * 0.64, d * 0.52);
      },
      HEAVIG_PALETTE.ochre,
      { depth: 0.7 },
    );
    P.marks("stripe", {
      color: HEAVIG_PALETTE.ink,
      alpha: 0.2,
      size: 0.14,
      density: 1,
    });
  };

  return prismFold(rectFootprint(w, d), {
    h,
    roof: "flat",
    paper,
    seed,
    center: true,
    paints: {
      wall: [frontWall, sideWall, sideWall, sideWall],
      roof: roofPaint,
    },
    print: { pxPerUnit },
  });
}

export function buildOfficeDesk(
  paper: PaperTextures,
  seed: number,
  options: { w?: number; d?: number; h?: number; res?: number; withMonitor?: boolean } = {},
): THREE.Group {
  const w = options.w ?? 4.8;
  const d = options.d ?? 2.4;
  const h = options.h ?? 2.1;
  const pxPerUnit = options.res ?? 46;

  const frontPaint: PaintFn = (P) => {
    paintCardBase(P, HEAVIG_PALETTE.wood, -0.18);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.woodLight;
        g.fillRect(w * 0.08, h * 0.12, w * 0.36, h * 0.72);
        g.fillRect(w * 0.56, h * 0.12, w * 0.36, h * 0.72);
      },
      HEAVIG_PALETTE.woodLight,
      { depth: 0.7 },
    );
    P.draw((g) => {
      g.fillStyle = HEAVIG_PALETTE.ochre;
      g.fillRect(w * 0.21, h * 0.58, w * 0.1, h * 0.06);
      g.fillRect(w * 0.21, h * 0.28, w * 0.1, h * 0.06);
      g.fillRect(w * 0.69, h * 0.58, w * 0.1, h * 0.06);
      g.fillRect(w * 0.69, h * 0.28, w * 0.1, h * 0.06);
    });
  };

  const topPaint: PaintFn = (P) => {
    paintCardBase(P, HEAVIG_PALETTE.woodLight, -0.14);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.teal;
        g.fillRect(-w * 0.3, d * 0.18, w * 0.44, d * 0.58);
      },
      HEAVIG_PALETTE.teal,
      { depth: 0.6 },
    );
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.creamSign;
        g.fillRect(w * 0.18, d * 0.24, w * 0.2, d * 0.48);
      },
      HEAVIG_PALETTE.creamSign,
      { depth: 0.55 },
    );
    P.draw((g) => {
      g.fillStyle = HEAVIG_PALETTE.terracotta;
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
    paints: { wall: frontPaint, roof: topPaint },
    print: { pxPerUnit },
  });

  if (options.withMonitor !== false && desk.userData.top) {
    const monPts = cutRect(1.85, 1.65, seed + 21, 0.015);
    const monPaint: PaintFn = (P) => {
      paintCardBase(P, HEAVIG_PALETTE.creamSign, -0.14);
      P.layer(
        (g) => {
          g.fillStyle = HEAVIG_PALETTE.tealDeep;
          g.fillRect(-0.74, 0.38, 1.48, 1.06);
        },
        HEAVIG_PALETTE.tealDeep,
        { depth: 0.7 },
      );
      P.layer(
        (g) => {
          g.fillStyle = HEAVIG_PALETTE.amberGlow;
          g.fillRect(-0.62, 0.5, 1.24, 0.82);
        },
        HEAVIG_PALETTE.amberGlow,
        { depth: 0.5 },
      );
      P.draw((g) => {
        g.fillStyle = HEAVIG_PALETTE.ink;
        g.fillRect(-0.5, 1.08, 0.72, 0.07);
        g.fillRect(-0.5, 0.9, 0.94, 0.07);
        g.fillRect(-0.5, 0.72, 0.54, 0.07);
        g.fillStyle = HEAVIG_PALETTE.slate;
        g.fillRect(-0.34, 0.02, 0.68, 0.28);
      });
      P.glow((gc) => {
        gc.fillRect(-0.6, 0.52, 1.2, 0.78);
      });
    };
    const monitor = makeCard(monPts, {
      paint: monPaint,
      paper,
      seed: seed + 22,
      pxPerUnit,
      glow: 0.45,
      glowColor: HEAVIG_PALETTE.amberGlow,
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
  options: { w?: number; d?: number; h?: number; color?: string; res?: number } = {},
): THREE.Group {
  const w = options.w ?? 2.2;
  const d = options.d ?? 2.0;
  const h = options.h ?? 3.8;
  const baseColor = options.color ?? HEAVIG_PALETTE.ochre;
  const pxPerUnit = options.res ?? 44;

  const front: PaintFn = (P) => {
    paintCardBase(P, baseColor, -0.16);
    const drawers = 3;
    const dh = (h * 0.84) / drawers;
    P.layer(
      (g) => {
        for (let i = 0; i < drawers; i++) {
          const y = h * 0.08 + i * dh;
          g.fillStyle = shade(baseColor, 0.1);
          g.fillRect(w * 0.12, y + dh * 0.08, w * 0.76, dh * 0.82);
        }
      },
      shade(baseColor, 0.1),
      { depth: 0.7 },
    );
    P.draw((g) => {
      for (let i = 0; i < drawers; i++) {
        const y = h * 0.08 + i * dh;
        g.fillStyle = HEAVIG_PALETTE.creamSign;
        g.fillRect(w * 0.32, y + dh * 0.54, w * 0.36, dh * 0.22);
        g.fillStyle = HEAVIG_PALETTE.ink;
        g.fillRect(w * 0.38, y + dh * 0.28, w * 0.24, dh * 0.1);
      }
    });
  };

  const side: PaintFn = (P) => {
    paintCardBase(P, shade(baseColor, -0.06), -0.2);
    P.marks("panel", { color: HEAVIG_PALETTE.ink, alpha: 0.18, size: 0.35 });
  };

  const top: PaintFn = (P) => {
    paintCardBase(P, shade(baseColor, 0.08), -0.12);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.terracotta;
        g.fillRect(-w * 0.28, d * 0.25, w * 0.56, d * 0.45);
      },
      HEAVIG_PALETTE.terracotta,
      { depth: 0.6 },
    );
  };

  return prismFold(rectFootprint(w, d), {
    h,
    roof: "flat",
    paper,
    seed,
    center: true,
    paints: { wall: [front, side, side, side], roof: top },
    print: { pxPerUnit },
  });
}

export function buildPottedPlant(
  paper: PaperTextures,
  seed: number,
  options: { scale?: number; res?: number } = {},
): THREE.Group {
  const s = options.scale ?? 1;
  const pxPerUnit = options.res ?? 46;
  const r = rng(seed);
  const crown = shape.radial(r, {
    rx: 1.55 * s,
    ry: 1.75 * s,
    cy: 2.65 * s,
    lobes: 7,
    depth: 0.18,
    stalk: { w: 0.95 * s, base: 0 },
    n: 48,
  });
  const pts = snapBase(roughen(crown, r, { amp: 0.04 * s, step: 0.14, keepBase: true }));

  const paint: PaintFn = (P) => {
    paintCardBase(P, HEAVIG_PALETTE.moss, -0.22);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.terracotta;
        g.beginPath();
        g.moveTo(-0.56 * s, 0);
        g.lineTo(0.56 * s, 0);
        g.lineTo(0.72 * s, 1.15 * s);
        g.lineTo(-0.72 * s, 1.15 * s);
        g.closePath();
        g.fill();
      },
      HEAVIG_PALETTE.terracotta,
      { depth: 0.9 },
    );
    P.layer(
      (g) => {
        g.fillStyle = shade(HEAVIG_PALETTE.terracotta, 0.14);
        g.fillRect(-0.8 * s, 1.0 * s, 1.6 * s, 0.24 * s);
      },
      shade(HEAVIG_PALETTE.terracotta, 0.14),
      { depth: 0.6 },
    );
    P.layer(
      (g) => {
        const angles = [-2.2, -1.65, -1.05, -0.45, 0.2, 0.85, 1.45, 2.05, 2.65];
        for (let i = 0; i < angles.length; i++) {
          const ang = angles[i] ?? 0;
          g.fillStyle = i % 2 === 0 ? HEAVIG_PALETTE.mossLight : shade(HEAVIG_PALETTE.moss, -0.14);
          fillLeaf(
            g,
            Math.cos(ang) * 0.28 * s,
            2.45 * s + Math.sin(ang) * 0.25 * s,
            1.15 * s,
            ang,
            0.34,
          );
        }
      },
      HEAVIG_PALETTE.mossLight,
      { depth: 0.75 },
    );
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.ochre;
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + 0.5;
          g.beginPath();
          g.arc(
            Math.cos(ang) * 0.55 * s,
            2.6 * s + Math.sin(ang) * 0.5 * s,
            0.13 * s,
            0,
            Math.PI * 2,
          );
          g.fill();
        }
      },
      HEAVIG_PALETTE.ochre,
      { depth: 0.5 },
    );
  };

  return crossCard(pts, {
    paint,
    paper,
    seed,
    pxPerUnit,
  });
}

export function buildLampPost(
  paper: PaperTextures,
  seed: number,
  options: { h?: number; res?: number } = {},
): THREE.Group {
  const h = options.h ?? 5.4;
  const pxPerUnit = options.res ?? 44;
  const pts: Point2[] = snapBase([
    [-0.55, 0],
    [0.55, 0],
    [0.34, 0.5],
    [0.24, h * 0.72],
    [0.92, h * 0.76],
    [0.64, h],
    [-0.64, h],
    [-0.92, h * 0.76],
    [-0.24, h * 0.72],
    [-0.34, 0.5],
  ]);

  const paint: PaintFn = (P) => {
    paintCardBase(P, HEAVIG_PALETTE.ink, -0.15);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.ochre;
        g.fillRect(-0.46, 0, 0.92, 0.44);
      },
      HEAVIG_PALETTE.ochre,
      { depth: 0.7 },
    );
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.amberGlow;
        g.beginPath();
        g.moveTo(-0.84, h * 0.78);
        g.lineTo(0.84, h * 0.78);
        g.lineTo(0.56, h * 0.96);
        g.lineTo(-0.56, h * 0.96);
        g.closePath();
        g.fill();
      },
      HEAVIG_PALETTE.amberGlow,
      { depth: 0.8 },
    );
    P.glow((gc) => {
      gc.beginPath();
      gc.moveTo(-0.76, h * 0.8);
      gc.lineTo(0.76, h * 0.8);
      gc.lineTo(0.5, h * 0.94);
      gc.lineTo(-0.5, h * 0.94);
      gc.closePath();
      gc.fill();
    });
  };

  return crossCard(pts, {
    paint,
    paper,
    seed,
    pxPerUnit,
    glow: 0.7,
    glowColor: HEAVIG_PALETTE.amberGlow,
  });
}

export function buildNoticeBoard(
  paper: PaperTextures,
  seed: number,
  headline: string,
  subline: string,
  options: { w?: number; h?: number; accent?: string; res?: number } = {},
): THREE.Mesh {
  const w = options.w ?? 7.4;
  const h = options.h ?? 4.6;
  const accent = options.accent ?? HEAVIG_PALETTE.teal;
  const pxPerUnit = options.res ?? 54;
  const pts = cutRect(w, h, seed, 0.01);

  const paint: PaintFn = (P) => {
    paintCardBase(P, HEAVIG_PALETTE.wood, -0.18);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.creamSign;
        g.fillRect(-w * 0.44, h * 0.1, w * 0.88, h * 0.8);
      },
      HEAVIG_PALETTE.creamSign,
      { depth: 0.85 },
    );
    P.layer(
      (g) => {
        g.fillStyle = accent;
        g.fillRect(-w * 0.44, h * 0.72, w * 0.88, h * 0.18);
      },
      accent,
      { depth: 0.6 },
    );
    P.draw((g) => {
      g.save();
      g.scale(1, -1);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = HEAVIG_PALETTE.core;
      g.font = `700 ${h * 0.072}px Georgia, serif`;
      g.fillText(headline, 0, -h * 0.81);
      g.fillStyle = HEAVIG_PALETTE.ink;
      g.font = `700 ${h * 0.09}px Georgia, serif`;
      g.fillText(subline, 0, -h * 0.48);
      g.fillStyle = HEAVIG_PALETTE.terracotta;
      g.fillRect(-w * 0.34, -h * 0.3, w * 0.22, h * 0.12);
      g.fillStyle = HEAVIG_PALETTE.ochre;
      g.fillRect(w * 0.1, -h * 0.32, w * 0.24, h * 0.14);
      g.restore();
    });
  };

  return makeCard(pts, {
    paint,
    paper,
    seed,
    pxPerUnit,
  });
}

export function buildWallPartition(
  paper: PaperTextures,
  seed: number,
  options: { w?: number; h?: number; color?: string; windows?: boolean; res?: number } = {},
): THREE.Mesh {
  const w = options.w ?? 11;
  const h = options.h ?? 7.4;
  const color = options.color ?? "#d5cbb6";
  const pxPerUnit = options.res ?? 40;
  const pts = cutRect(w, h, seed, 0.008);

  const paint: PaintFn = (P) => {
    paintCardBase(P, color, -0.14);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.wood;
        g.fillRect(-w * 0.5, 0, w, h * 0.18);
      },
      HEAVIG_PALETTE.wood,
      { depth: 0.8 },
    );
    if (options.windows) {
      const cols = 3;
      const ww = (w * 0.72) / cols;
      P.layer(
        (g) => {
          for (let i = 0; i < cols; i++) {
            const x = -w * 0.36 + i * ww + ww * 0.08;
            g.fillStyle = HEAVIG_PALETTE.tealDeep;
            g.fillRect(x, h * 0.34, ww * 0.84, h * 0.5);
          }
        },
        HEAVIG_PALETTE.tealDeep,
        { depth: 0.7 },
      );
      P.layer(
        (g) => {
          for (let i = 0; i < cols; i++) {
            const x = -w * 0.36 + i * ww + ww * 0.14;
            g.fillStyle = HEAVIG_PALETTE.amberGlow;
            g.fillRect(x, h * 0.39, ww * 0.72, h * 0.4);
          }
        },
        HEAVIG_PALETTE.amberGlow,
        { depth: 0.5 },
      );
      P.draw((g) => {
        g.fillStyle = HEAVIG_PALETTE.ink;
        for (let i = 0; i < cols; i++) {
          const x = -w * 0.36 + i * ww + ww * 0.5;
          g.fillRect(x - 0.08, h * 0.36, 0.16, h * 0.46);
        }
        g.fillRect(-w * 0.36, h * 0.58, w * 0.72, 0.16);
      });
      P.glow((gc) => {
        for (let i = 0; i < cols; i++) {
          const x = -w * 0.36 + i * ww + ww * 0.16;
          gc.fillRect(x, h * 0.4, ww * 0.68, h * 0.36);
        }
      });
    } else {
      P.marks("panel", {
        color: HEAVIG_PALETTE.ink,
        alpha: 0.16,
        size: 0.24,
        density: 0.85,
      });
    }
  };

  return makeCard(pts, {
    paint,
    paper,
    seed,
    pxPerUnit,
    glow: 0.36,
    glowColor: HEAVIG_PALETTE.amberGlow,
  });
}

export function buildArchiveStack(
  paper: PaperTextures,
  seed: number,
  options: { scale?: number; res?: number } = {},
): THREE.Group {
  const s = options.scale ?? 1;
  const pxPerUnit = options.res ?? 36;
  const pts = cutRect(2.6 * s, 2.2 * s, seed, 0.018);

  const paint: PaintFn = (P) => {
    paintCardBase(P, "#c6a477", -0.18);
    P.layer(
      (g) => {
        g.fillStyle = HEAVIG_PALETTE.creamSign;
        g.fillRect(-0.7 * s, 0.8 * s, 1.4 * s, 0.65 * s);
      },
      HEAVIG_PALETTE.creamSign,
      { depth: 0.6 },
    );
    P.draw((g) => {
      g.fillStyle = HEAVIG_PALETTE.terracotta;
      g.fillRect(-0.55 * s, 1.12 * s, 1.1 * s, 0.12 * s);
      g.fillStyle = HEAVIG_PALETTE.ink;
      g.fillRect(-0.45 * s, 0.92 * s, 0.9 * s, 0.08 * s);
    });
  };

  return fanCard(pts, {
    paint,
    paper,
    seed,
    pxPerUnit,
    effects: 0,
    rear: { scale: 1.12, shift: 0.22, dz: -0.35 * s, tone: 0.88 },
  });
}

function buildHumanStandeeOutline(seed: number, width: number, height: number): Point2[] {
  const hw = width / 2;
  const raw: Point2[] = [
    [-hw * 0.56, 0],
    [hw * 0.56, 0],
    [hw * 0.64, height * 0.3],
    [hw * 0.86, height * 0.48],
    [hw * 0.78, height * 0.64],
    [hw * 0.44, height * 0.71],
    [hw * 0.54, height * 0.85],
    [hw * 0.38, height * 0.97],
    [0, height],
    [-hw * 0.38, height * 0.97],
    [-hw * 0.54, height * 0.85],
    [-hw * 0.44, height * 0.71],
    [-hw * 0.78, height * 0.64],
    [-hw * 0.86, height * 0.48],
    [-hw * 0.64, height * 0.3],
  ];
  return snapBase(roughen(raw, rng(seed), { amp: 0.03, step: 0.16, keepBase: true }));
}

export function buildCharacterStandee(
  id: CharacterId,
  pose: CharacterPose,
  paper: PaperTextures,
  seed: number,
): THREE.Object3D {
  if (id === "gate") {
    const wrapper = new THREE.Group();
    const standPts = cutRect(1.2, 1.35, seed + 2, 0.015);
    const stand = makeCard(standPts, {
      paper,
      seed: seed + 3,
      pxPerUnit: 40,
      paint: (P) => {
        paintCardBase(P, HEAVIG_PALETTE.tealDeep, -0.18);
        P.layer(
          (g) => {
            g.fillStyle = HEAVIG_PALETTE.ochre;
            g.fillRect(-0.36, 0.14, 0.72, 0.95);
          },
          HEAVIG_PALETTE.ochre,
          { depth: 0.5 },
        );
      },
    });
    wrapper.add(stand);

    const diamond: Point2[] = [
      [0, -2.25],
      [1.95, 0],
      [0, 2.25],
      [-1.95, 0],
    ];
    const stack = extrudedLayerStack(diamond, {
      scale: 1,
      paper,
      seed,
      bevel: 0.02,
      layers: [
        { depth: 0.11, color: HEAVIG_PALETTE.tealDeep, z: 0, scale: 1 },
        { depth: 0.11, color: HEAVIG_PALETTE.ochre, z: 0.15, scale: 0.76 },
        {
          depth: 0.11,
          color: pose === "glitched" ? HEAVIG_PALETTE.terracotta : HEAVIG_PALETTE.creamSign,
          z: 0.3,
          scale: 0.5,
        },
        { depth: 0.11, color: HEAVIG_PALETTE.ink, z: 0.45, scale: 0.22 },
      ],
    });
    stack.position.set(0, 3.35, 0.08);
    wrapper.add(stack);
    wrapper.userData.follow = (p: number) => {
      const follow = stack.userData.follow as ((v: number) => void) | undefined;
      follow?.(p);
    };
    return wrapper;
  }

  const w = 3.1;
  const h = 5.4;
  const pts = buildHumanStandeeOutline(seed, w, h);

  const configByChar: Record<
    Exclude<CharacterId, "gate">,
    {
      coat: string;
      shirt: string;
      accent: string;
      hair: string;
      skin: string;
      glasses?: boolean;
      shades?: boolean;
      mug?: boolean;
      tie?: boolean;
      gavel?: boolean;
    }
  > = {
    maren: {
      coat: HEAVIG_PALETTE.moss,
      shirt: HEAVIG_PALETTE.creamSign,
      accent: HEAVIG_PALETTE.ochre,
      hair: "#3c2820",
      skin: "#eac8a6",
      glasses: true,
      mug: true,
    },
    trevor: {
      coat: HEAVIG_PALETTE.tealDeep,
      shirt: HEAVIG_PALETTE.core,
      accent: HEAVIG_PALETTE.terracotta,
      hair: "#5a4231",
      skin: "#ecc7a3",
      tie: true,
    },
    gavin: {
      coat: HEAVIG_PALETTE.plum,
      shirt: HEAVIG_PALETTE.ochre,
      accent: HEAVIG_PALETTE.teal,
      hair: "#4d3629",
      skin: "#e8c4a0",
      shades: true,
    },
    senator: {
      coat: "#5c353a",
      shirt: HEAVIG_PALETTE.core,
      accent: HEAVIG_PALETTE.ochre,
      hair: "#b9b3a8",
      skin: "#e9c6a4",
      glasses: true,
      gavel: true,
    },
  };

  const cfg = configByChar[id];

  const paint: PaintFn = (P) => {
    paintCardBase(P, cfg.coat, -0.14);

    P.layer(
      (g) => {
        g.fillStyle = shade(cfg.coat, -0.24);
        g.fillRect(-0.78, 0, 0.62, h * 0.32);
        g.fillRect(0.16, 0, 0.62, h * 0.32);
      },
      shade(cfg.coat, -0.24),
      { depth: 0.65 },
    );

    P.layer(
      (g) => {
        g.fillStyle = cfg.coat;
        g.beginPath();
        g.moveTo(-1.05, h * 0.28);
        g.lineTo(1.05, h * 0.28);
        g.lineTo(1.22, h * 0.56);
        g.lineTo(0.76, h * 0.71);
        g.lineTo(-0.76, h * 0.71);
        g.lineTo(-1.22, h * 0.56);
        g.closePath();
        g.fill();
      },
      cfg.coat,
      { depth: 0.8 },
    );

    P.layer(
      (g) => {
        g.fillStyle = cfg.shirt;
        g.beginPath();
        g.moveTo(-0.46, h * 0.72);
        g.lineTo(0.46, h * 0.72);
        g.lineTo(0, h * 0.46);
        g.closePath();
        g.fill();
      },
      cfg.shirt,
      { depth: 0.6 },
    );

    if (cfg.tie) {
      P.layer(
        (g) => {
          g.fillStyle = cfg.accent;
          g.beginPath();
          g.moveTo(-0.14, h * 0.68);
          g.lineTo(0.14, h * 0.68);
          g.lineTo(0.22, h * 0.42);
          g.lineTo(0, h * 0.34);
          g.lineTo(-0.22, h * 0.42);
          g.closePath();
          g.fill();
        },
        cfg.accent,
        { depth: 0.55 },
      );
    }

    if (cfg.mug) {
      P.layer(
        (g) => {
          g.fillStyle = HEAVIG_PALETTE.ochre;
          g.fillRect(0.58, h * 0.4, 0.56, 0.64);
        },
        HEAVIG_PALETTE.ochre,
        { depth: 0.65 },
      );
      P.draw((g) => {
        g.strokeStyle = HEAVIG_PALETTE.ink;
        g.lineWidth = 0.08;
        g.beginPath();
        g.arc(1.14, h * 0.4 + 0.32, 0.16, -Math.PI * 0.5, Math.PI * 0.5);
        g.stroke();
      });
    }

    if (cfg.gavel) {
      P.layer(
        (g) => {
          g.fillStyle = HEAVIG_PALETTE.wood;
          g.fillRect(-1.12, h * 0.42, 0.72, 0.3);
        },
        HEAVIG_PALETTE.wood,
        { depth: 0.6 },
      );
    }

    P.layer(
      (g) => {
        g.fillStyle = cfg.hair;
        g.beginPath();
        g.arc(0, h * 0.84, 0.88, 0, Math.PI * 2);
        g.fill();
      },
      cfg.hair,
      { depth: 0.85 },
    );

    P.layer(
      (g) => {
        g.fillStyle = cfg.skin;
        g.beginPath();
        g.ellipse(0, h * 0.82, 0.64, 0.68, 0, 0, Math.PI * 2);
        g.fill();
      },
      cfg.skin,
      { depth: 0.75 },
    );

    P.layer(
      (g) => {
        g.fillStyle = cfg.hair;
        g.beginPath();
        g.arc(0, h * 0.89, 0.68, 0.15, Math.PI - 0.15);
        g.fill();
      },
      cfg.hair,
      { depth: 0.6 },
    );

    P.draw((g) => {
      g.fillStyle = rgba(HEAVIG_PALETTE.terracotta, 0.28);
      g.beginPath();
      g.arc(-0.34, h * 0.77, 0.12, 0, Math.PI * 2);
      g.arc(0.34, h * 0.77, 0.12, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = HEAVIG_PALETTE.ink;
      g.strokeStyle = HEAVIG_PALETTE.ink;
      g.lineCap = "round";

      if (cfg.shades) {
        g.fillStyle = HEAVIG_PALETTE.ink;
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

        if (cfg.glasses) {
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
      if (pose === "annoyed" || pose === "ominous") {
        g.beginPath();
        g.moveTo(-0.36, h * 0.92);
        g.lineTo(-0.1, h * 0.89);
        g.moveTo(0.36, h * 0.92);
        g.lineTo(0.1, h * 0.89);
        g.stroke();
        g.beginPath();
        g.moveTo(-0.16, h * 0.72);
        g.lineTo(0.16, h * 0.72);
        g.stroke();
      } else if (pose === "panicked") {
        g.beginPath();
        g.ellipse(0, h * 0.72, 0.14, 0.11, 0, 0, Math.PI * 2);
        g.stroke();
      } else {
        g.beginPath();
        g.arc(0, h * 0.75, 0.18, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
      }
    });
  };

  return makeCard(pts, {
    paint,
    paper,
    seed,
    pxPerUnit: 52,
    back: "mirror",
    thickness: 0.11,
    edgeWidth: 0.075,
  });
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
  const floorByBackdrop: Record<BackdropId, { light: string; dark: string; accent: string }> = {
    lobby: { light: "#dfd7c4", dark: "#cbc3af", accent: "#4b767b" },
    "sub-basement": { light: "#d6d1c2", dark: "#c3beae", accent: "#cf9b42" },
    boardroom: { light: "#dcc8ab", dark: "#c6ad8b", accent: "#9e4c38" },
    "server-vault": { light: "#cfd5d0", dark: "#b9c2bc", accent: "#4b767b" },
    "keynote-stage": { light: "#d8c9b0", dark: "#c3b193", accent: "#c78e3b" },
    "airport-feed": { light: "#d5d3cc", dark: "#c1beb4", accent: "#6d5678" },
    "rooftop-rain": { light: "#bfc6c8", dark: "#aab3b8", accent: "#4b767b" },
    "senate-chamber": { light: "#d8cbb8", dark: "#c2b09a", accent: "#8c4347" },
  };

  const pal = floorByBackdrop[backdrop];
  g.fillStyle = pal.light;
  g.fillRect(0, 0, size, size);

  const tiles = backdrop === "lobby" || backdrop === "airport-feed" ? 12 : 16;
  const step = size / tiles;
  for (let row = 0; row < tiles; row++) {
    for (let col = 0; col < tiles; col++) {
      if ((row + col) % 2 === 0) {
        g.fillStyle = rgba(pal.dark, backdrop === "lobby" ? 0.55 : 0.28);
        g.fillRect(col * step, row * step, step, step);
      }
      g.strokeStyle = rgba(HEAVIG_PALETTE.ink, 0.14);
      g.lineWidth = 1.5;
      g.strokeRect(col * step, row * step, step, step);
    }
  }

  for (let i = 0; i < 34; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 60 + r() * 140;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, rgba(r() > 0.5 ? HEAVIG_PALETTE.core : pal.dark, 0.16));
    gr.addColorStop(1, rgba(pal.light, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }

  g.save();
  g.strokeStyle = rgba(pal.accent, 0.5);
  g.lineWidth = 18;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(size * 0.14, size * 0.92);
  g.quadraticCurveTo(size * 0.44, size * 0.62, size * 0.52, size * 0.48);
  g.quadraticCurveTo(size * 0.6, size * 0.34, size * 0.84, size * 0.14);
  g.stroke();

  g.strokeStyle = rgba(HEAVIG_PALETTE.core, 0.55);
  g.lineWidth = 4;
  g.setLineDash([14, 12]);
  g.stroke();
  g.restore();

  if (backdrop === "boardroom" || backdrop === "senate-chamber") {
    g.fillStyle = rgba(pal.accent, 0.42);
    g.fillRect(size * 0.28, size * 0.36, size * 0.44, size * 0.28);
    g.strokeStyle = rgba(HEAVIG_PALETTE.core, 0.65);
    g.lineWidth = 6;
    g.strokeRect(size * 0.3, size * 0.38, size * 0.4, size * 0.24);
  }

  if (backdrop === "rooftop-rain") {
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
  switch (backdrop) {
    case "rooftop-rain":
      return "#b7c1c5";
    case "server-vault":
      return "#c8d0cb";
    case "boardroom":
      return "#d6c2a4";
    case "senate-chamber":
      return "#d0c1ad";
    default:
      return mix("#dcd5c3", HEAVIG_PALETTE.page, 0.35);
  }
}
