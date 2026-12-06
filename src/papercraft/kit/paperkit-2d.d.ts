export type Point2 = [number, number];

export interface BBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w: number;
  h: number;
}

export interface PrintContext {
  g: CanvasRenderingContext2D;
  r: () => number;
  box: BBox;
  px: number;
  pts: Point2[];
  U: number;
  clip(): void;
  unclip(): void;
  fill(color: string): void;
  gradient(c0: string, c1: string, angle?: number): void;
  innerShade(
    color: string,
    opts?: { dx?: number; dy?: number; blurPx?: number; alpha?: number },
  ): void;
  marks(
    kind: string,
    opts?: {
      color?: string;
      alpha?: number;
      size?: number;
      units?: boolean;
      density?: number;
      angle?: number;
      region?: BBox;
      width?: number;
      light?: string;
      lit?: number;
      dark?: string | null;
    },
  ): void;
  draw(fn: (g: CanvasRenderingContext2D, p: PrintContext) => void): void;
  layer(
    shape: Path2D | Point2[] | ((g: CanvasRenderingContext2D, p: PrintContext) => void),
    color?: string,
    opts?: {
      shadow?: number;
      lip?: number;
      shade?: number;
      rim?: number;
      felt?: number;
      depth?: number;
      alpha?: number;
      light?: [number, number];
      shadowColor?: string | null;
      lipColor?: string | null;
      shadeColor?: string | null;
      rimColor?: string | null;
    },
  ): void;
  parts(
    fn: (
      g: CanvasRenderingContext2D,
      ink: (color: string, how?: "layer" | "print") => string,
    ) => void,
    opts?: {
      shadow?: number;
      lip?: number;
      shade?: number;
      rim?: number;
      felt?: number;
      depth?: number;
      alpha?: number;
      light?: [number, number];
    },
  ): void;
  felt(amount?: number): void;
  glow(fn: (g: CanvasRenderingContext2D, p: PrintContext) => void): void;
  rim(opts?: {
    width?: number;
    color?: string;
    dark?: string;
    darkWidth?: number | null;
    light?: [number, number];
    wobble?: number;
    alpha?: number;
    skip?: ((x0: number, y0: number, x1: number, y1: number) => boolean) | null;
  }): void;
  outline(
    color: string,
    opts?: { widthPx?: number; misregPx?: [number, number]; alpha?: number },
  ): void;
  paper(sheet?: HTMLCanvasElement | null, strength?: number): void;
}

export type PaintFn = (p: PrintContext) => void;

export function rng(seed?: number): () => number;
export function toRGB(hex: string): [number, number, number];
export function toHex(rgb: [number, number, number] | number, g?: number, b?: number): string;
export function mix(a: string, b: string, t: number): string;
export function shade(c: string, k: number): string;
export function rgba(c: string, a: number): string;
export function paperSheet(opts?: {
  size?: number;
  color?: string;
  seed?: number;
  fibres?: number;
  mottle?: number;
  grain?: number;
  tooth?: number;
  inclusions?: number;
  direction?: number;
}): HTMLCanvasElement;
export function normalMap(sheet: HTMLCanvasElement, strength?: number): HTMLCanvasElement;
export function roughen(
  pts: Point2[],
  r?: () => number,
  opts?: { amp?: number; step?: number; tear?: number; keepBase?: boolean },
): Point2[];
export function fillLeaf(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  L: number,
  a: number,
  wf?: number,
): void;
export function fillLimb(
  g: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
  n?: number,
): void;
export const shape: {
  rect(w: number, h: number): Point2[];
  roundedRect(w: number, h: number, r?: number, segs?: number): Point2[];
  ngon(n: number, r?: number, rot?: number): Point2[];
  mound(r: () => number, opts?: { w?: number; h?: number; lobes?: number; depth?: number }): Point2[];
  hill(w: number, h: number, opts?: { seed?: number; bumps?: number }): Point2[];
  radial(
    r: () => number,
    opts?: {
      cx?: number;
      cy?: number;
      rx?: number;
      ry?: number;
      lobes?: number;
      depth?: number;
      spiky?: boolean;
      wobble?: number;
      n?: number;
      stalk?: { w: number; base: number } | null;
    },
  ): Point2[];
};
