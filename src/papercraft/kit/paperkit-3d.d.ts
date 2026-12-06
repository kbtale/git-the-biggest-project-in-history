import type * as THREE from "three";
import type { PaintFn, Point2 } from "./paperkit-2d.js";

export interface PaperTextures {
  sheet: HTMLCanvasElement;
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  unitsPerTile: number;
}

export interface HingeHandle {
  group: THREE.Group;
  pivot: THREE.Group;
  sway: number;
  open: number;
  p: number;
  set(open: number, delay?: number): void;
  reset(p?: number): void;
  update(dt: number): number;
}

export interface PaperLightsRig {
  key: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  sky: THREE.HemisphereLight;
}

export const PAPER_LIGHT: {
  wrap: { value: number };
  leak: { value: THREE.Color };
  trans: { value: number };
  transTint: { value: THREE.Color };
};

export function paperTextures(
  renderer: THREE.WebGLRenderer,
  opts?: {
    color?: string;
    seed?: number;
    size?: number;
    unitsPerTile?: number;
    normalStrength?: number;
    fibres?: number;
    mottle?: number;
  },
): PaperTextures;

export function paperMaterial(opts?: {
  color?: string;
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  normalScale?: number;
  side?: THREE.Side;
  emissive?: string | null;
  emissiveIntensity?: number;
  vertexColors?: boolean;
  alphaTest?: number;
}): THREE.MeshLambertMaterial;

export function makeCard(
  pts: Point2[],
  opts?: {
    paint?: PaintFn | null;
    paper?: PaperTextures;
    thickness?: number;
    edgeWidth?: number;
    edgeColor?: string | null;
    contact?: { amount: number; height: number; color?: string };
    folds?: string[] | ((x0: number, y0: number, x1: number, y1: number) => boolean);
    rimLight?: [number, number];
    back?: "kraft" | "mirror" | PaintFn | false;
    backRes?: number;
    glow?: number;
    glowColor?: string;
    tone?: number;
    pxPerUnit?: number;
    seed?: number;
    effects?: number;
    holes?: Point2[][] | null;
  },
): THREE.Mesh;

export function crossCard(
  pts: Point2[],
  opts?: {
    paint?: PaintFn | null;
    paper?: PaperTextures;
    thickness?: number;
    edgeWidth?: number;
    back?: "kraft" | "mirror" | PaintFn | false;
    halves?: "both" | "front" | "back";
    main?: "full" | "left" | "right";
    angle?: number;
    glow?: number;
    glowColor?: string;
    pxPerUnit?: number;
    seed?: number;
    effects?: number;
    second?: {
      pts?: Point2[];
      paint?: PaintFn;
      ymax?: number;
      scale?: number;
    };
  },
): THREE.Group;

export function fanCard(
  pts: Point2[],
  opts?: {
    paint?: PaintFn | null;
    paper?: PaperTextures;
    thickness?: number;
    pxPerUnit?: number;
    seed?: number;
    effects?: number;
    rear?: {
      scale?: number;
      shift?: number;
      dz?: number;
      tone?: number;
    };
  },
): THREE.Group;

export function prismFold(
  footprint: Point2[],
  opts?: {
    h?: number;
    roof?: "flat" | "pyramid" | "none";
    roofH?: number;
    paper: PaperTextures;
    seed?: number;
    thickness?: number;
    edgeWidth?: number;
    paints?: {
      wall?: PaintFn | PaintFn[];
      roof?: PaintFn | PaintFn[];
    };
    center?: boolean;
    print?: { pxPerUnit?: number; effects?: number };
  },
): THREE.Group;

export function extrudedLayerStack(
  shape2d: Point2[] | THREE.Shape,
  opts?: {
    scale?: number;
    layers?: Array<{
      depth?: number;
      color?: string;
      z?: number;
      scale?: number;
      edgeColor?: string;
    }>;
    holes?: Point2[][] | null;
    paper?: PaperTextures | null;
    edgeColor?: string;
    bevel?: number;
    curveSegments?: number;
    seed?: number;
  },
): THREE.Group;

export function hinge(
  child: THREE.Object3D,
  opts?: {
    at?: THREE.Vector3;
    yaw?: number;
    open?: number;
    size?: number;
    flat?: number;
    rest?: number;
    delay?: number;
  },
): HingeHandle;

export function paperLights(
  scene: THREE.Scene,
  opts?: {
    key?: string;
    keyIntensity?: number;
    keyDir?: [number, number, number];
    fill?: string;
    fillIntensity?: number;
    fillDir?: [number, number, number];
    sky?: string;
    ground?: string;
    skyIntensity?: number;
    target?: THREE.Vector3;
    shadowExtent?: number;
    mapSize?: number;
    distance?: number;
  },
): PaperLightsRig;

export function enableSoftShadows(
  light: THREE.DirectionalLight,
  opts?: {
    softness?: number;
    maxPenumbra?: number;
    minPenumbra?: number;
    sheet?: number;
    blockerSamples?: number;
    filterSamples?: number;
  },
): boolean;

export class PaperPost {
  focus: THREE.Vector3;
  o: {
    focusBand: number;
    ramp: number;
    maxBlur: number;
    nearGain: number;
    farGain: number;
    depthWeight: number;
    taps: number;
    highlightBoost: number;
    falloff: number;
    falloffTint: number;
    edgeLine: number;
    edgeLineColor: string;
    edgeLinePx: number;
    ao: number;
    aoRadius: number;
    aoBias: number;
    aoTint: string;
    exposure: number;
    tint: [number, number, number];
    saturation: number;
    contrast: number;
    greenDesat: number;
    shadowTint: string;
    shadowLift: number;
    haze: string;
    hazeStart: number;
    hazeEnd: number;
    hazeAmount: number;
    vignette: number;
    vignetteColor: string;
    grain: number;
    grainSize: number;
    chroma: number;
    sharpen: number;
  };
  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    opts?: Partial<PaperPost["o"]>,
  );
  apply(): void;
  setSize(w: number, h: number): void;
  render(time?: number): void;
  dispose(): void;
}
