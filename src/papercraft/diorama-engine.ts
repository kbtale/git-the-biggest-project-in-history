import * as THREE from "three";
import { playRoomFlap } from "../audio/sound";
import type { BackdropId, MoodId, StageCharacter } from "../vn/types";
import { windSway } from "./kit/paper-motion.js";
import {
  enableSoftShadows,
  type HingeHandle,
  hinge,
  PAPER_LIGHT,
  type PaperLightsRig,
  PaperPost,
  type PaperTextures,
  paperLights,
  paperMaterial,
  paperTextures,
} from "./kit/paperkit-3d.js";
import {
  buildArchiveStack,
  buildCharacterStandee,
  buildFilingCabinet,
  buildLampPost,
  buildNoticeBoard,
  buildOfficeDesk,
  buildPottedPlant,
  buildServerRack,
  buildWallPartition,
  createOfficeGroundTexture,
  HEAVIG_PALETTE,
  mixGroundBg,
} from "./office-art";

interface MoodLightingConfig {
  key: string;
  keyIntensity: number;
  fill: string;
  fillIntensity: number;
  sky: string;
  ground: string;
  skyIntensity: number;
  leak: string;
  wrap: number;
  aoTint: string;
  shadowTint: string;
  haze: string;
  hazeAmount: number;
  exposure: number;
  vignette: number;
  vignetteColor: string;
}

const MOOD_PRESETS: Record<MoodId, MoodLightingConfig> = {
  normal: {
    key: "#ffe2be",
    keyIntensity: 3.1,
    fill: "#f2e2cb",
    fillIntensity: 0.92,
    sky: "#fff2de",
    ground: "#b89f7d",
    skyIntensity: 0.48,
    leak: "#9c6334",
    wrap: 0.32,
    aoTint: "#5a3519",
    shadowTint: "#3c220e",
    haze: "#d8c5a3",
    hazeAmount: 0.24,
    exposure: 0.84,
    vignette: 0.04,
    vignetteColor: "#2d1a0d",
  },
  "amber-alert": {
    key: "#ffc98a",
    keyIntensity: 3.35,
    fill: "#c8bed6",
    fillIntensity: 0.86,
    sky: "#ffe7c4",
    ground: "#917762",
    skyIntensity: 0.44,
    leak: "#965132",
    wrap: 0.32,
    aoTint: "#5c2e18",
    shadowTint: "#421e0d",
    haze: "#dfb887",
    hazeAmount: 0.28,
    exposure: 0.86,
    vignette: 0.08,
    vignetteColor: "#2e160a",
  },
  "red-alert": {
    key: "#ffb699",
    keyIntensity: 3.2,
    fill: "#937ba6",
    fillIntensity: 1.05,
    sky: "#d1a3ab",
    ground: "#6c4855",
    skyIntensity: 0.65,
    leak: "#7c3f4d",
    wrap: 0.34,
    aoTint: "#4d212b",
    shadowTint: "#3a1622",
    haze: "#bf888c",
    hazeAmount: 0.32,
    exposure: 0.9,
    vignette: 0.11,
    vignetteColor: "#291118",
  },
  "keynote-glare": {
    key: "#fff0d6",
    keyIntensity: 3.4,
    fill: "#c2d6e8",
    fillIntensity: 1.0,
    sky: "#e8f0f7",
    ground: "#9ba4ad",
    skyIntensity: 0.52,
    leak: "#6b7d94",
    wrap: 0.3,
    aoTint: "#3b4859",
    shadowTint: "#253042",
    haze: "#cdd6de",
    hazeAmount: 0.22,
    exposure: 0.86,
    vignette: 0.05,
    vignetteColor: "#1b2430",
  },
  noir: {
    key: "#c9d8ff",
    keyIntensity: 2.0,
    fill: "#8298cf",
    fillIntensity: 0.82,
    sky: "#5872b8",
    ground: "#353b59",
    skyIntensity: 0.78,
    leak: "#36468a",
    wrap: 0.38,
    aoTint: "#202b57",
    shadowTint: "#1a224d",
    haze: "#425385",
    hazeAmount: 0.45,
    exposure: 0.94,
    vignette: 0.11,
    vignetteColor: "#141833",
  },
};

type PropSpec =
  | { kind: "wall"; w: number; h: number; windows: boolean; color: string }
  | { kind: "board"; headline: string; subline: string; w: number; h: number; accent: string }
  | { kind: "desk"; w: number; d: number; h: number; withMonitor: boolean }
  | { kind: "rack"; w?: number; d?: number; h?: number }
  | { kind: "cabinet"; h?: number; color?: string }
  | { kind: "plant"; scale: number }
  | { kind: "lamp"; h?: number }
  | { kind: "archive"; scale: number };

interface PropPlacement {
  spec: PropSpec;
  x: number;
  z: number;
  seed: number;
  yaw: number;
  delay: number;
  swayAmp: number;
}

const PAL = HEAVIG_PALETTE;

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
const archive = (scale: number): PropSpec => ({ kind: "archive", scale });

const FOREGROUND_ARCHIVES: PropPlacement[] = [
  put(archive(1.35), -13.2, 8.8, 901, 0.24, 0.02),
  put(archive(1.25), 13.4, 9.0, 902, -0.26, 0.03),
];

const ROOM_LAYOUTS: Record<BackdropId, PropPlacement[]> = {
  lobby: [
    put(wall(12, 7.8, true, "#d4cbb8"), -7.2, -10.5, 101, 0.14, 0.05),
    put(wall(12, 7.8, true, "#d4cbb8"), 7.2, -10.5, 102, -0.14, 0.09),
    put(board("HEAVIG CORP", "PROJECT PROVIDENCE", 8.2, 4.8, PAL.tealDeep), 0, -9.2, 103, 0, 0.12),
    put(desk(6.4, 2.6, 2.2), 0, -5.2, 104, 0, 0.18),
    put(plant(1.15), -7.8, -5.0, 105, 0.78, 0.22, 0.025),
    put(plant(1.05), 8.0, -5.2, 106, -0.78, 0.25, 0.025),
    put(lamp(), -11.2, -2.6, 107, 0, 0.28, 0.01),
    put(lamp(), 11.2, -2.6, 108, 0, 0.3, 0.01),
  ],
  "sub-basement": [
    put(wall(11, 7.2, false, "#cdc6b4"), -7.5, -10.5, 201, 0.12, 0.04),
    put(wall(11, 7.2, false, "#cdc6b4"), 7.5, -10.5, 202, -0.12, 0.07),
    put(
      board("SUB-BASEMENT B", "00 DAYS SINCE FORCE PUSH", 8.6, 4.5, PAL.terracotta),
      0,
      -9.4,
      203,
      0,
      0.11,
    ),
    put(rack(), -9.6, -6.2, 204, 0.28, 0.15),
    put(rack(), 9.6, -6.2, 205, -0.28, 0.18),
    put(desk(5.2, 2.5, 2.1), -3.8, -5.2, 206, 0.1, 0.21),
    put(cabinet(), 5.0, -5.8, 207, -0.18, 0.24),
    put(cabinet(undefined, PAL.teal), 7.4, -5.2, 208, -0.22, 0.27),
    put(plant(0.95), -11.4, -1.8, 209, 0.78, 0.3, 0.024),
    put(lamp(), 11.4, -2.0, 210, -0.45, 0.32, 0.01),
  ],
  boardroom: [
    put(wall(12, 7.6, true, "#d6cab5"), -6.8, -10.6, 301, 0.1, 0.05),
    put(wall(12, 7.6, true, "#d6cab5"), 6.8, -10.6, 302, -0.1, 0.08),
    put(board("FLOOR 42 SYNERGY", "Q4 HYPE +4200%", 7.8, 4.5, PAL.ochre), 0, -9.3, 303, 0, 0.12),
    put(desk(8.4, 3.4, 2.0, false), 0, -4.8, 304, 0, 0.18),
    put(plant(1.2), -9.4, -5.8, 305, 0.78, 0.22, 0.022),
    put(plant(1.1), 9.4, -5.8, 306, -0.78, 0.25, 0.022),
  ],
  "server-vault": [
    ...Array.from({ length: 6 }, (_, i) => {
      const x = -11.5 + i * 4.6;
      const z = i === 2 || i === 3 ? -9.5 : -6.6;
      return put(
        rack(i % 2 === 0 ? 6.6 : 5.8),
        x,
        z,
        401 + i,
        x < 0 ? 0.22 : -0.22,
        0.05 + i * 0.04,
      );
    }),
    put(desk(4.6, 2.3, 2.0), 0, -5.6, 410, 0, 0.28),
    put(lamp(), -10.8, -1.8, 411, 0, 0.32),
    put(lamp(), 10.8, -1.8, 412, 0, 0.34),
  ],
  "keynote-stage": [
    put(
      board("PROVIDENCE 365", "LIVE INVESTOR KEYNOTE", 11.4, 6.2, PAL.tealDeep),
      0,
      -9.2,
      501,
      0,
      0.08,
    ),
    put(desk(3.4, 2.0, 2.6, true), -4.2, -4.8, 502, 0.16, 0.18),
    put(lamp(6.4), -9.6, -5.8, 503, 0, 0.22),
    put(lamp(6.4), 9.6, -5.8, 504, 0, 0.24),
    put(plant(1.15), 9.2, -2.4, 505, -0.78, 0.28, 0.02),
  ],
  "airport-feed": [
    put(
      board("GATE B14 BOARDING", "FLIGHT NV-404 TO DESERT", 9.2, 5.0, PAL.plum),
      0,
      -9.4,
      601,
      0,
      0.08,
    ),
    put(cabinet(3.2, PAL.slate), -7.8, -6.2, 602, 0.2, 0.16),
    put(cabinet(2.8, PAL.terracotta), 7.8, -6.2, 603, -0.2, 0.2),
    put(lamp(), -10.4, -2.5, 604, 0, 0.24),
    put(lamp(), 10.4, -2.5, 605, 0, 0.26),
  ],
  "rooftop-rain": [
    put(rack(3.4, 4.4, 3.0), -8.6, -7.2, 701, 0.22, 0.08),
    put(rack(4.2, 4.0, 2.8), 8.8, -7.6, 702, -0.24, 0.14),
    put(lamp(6.2), -4.6, -8.8, 703, 0, 0.18),
    put(lamp(6.2), 4.6, -8.8, 704, 0, 0.22),
    put(plant(1.05), -10.8, -2.2, 705, 0.78, 0.26, 0.04),
  ],
  "senate-chamber": [
    put(wall(12, 7.8, false, "#c9baa6"), -7.4, -10.6, 801, 0.12, 0.05),
    put(wall(12, 7.8, false, "#c9baa6"), 7.4, -10.6, 802, -0.12, 0.08),
    put(
      board("SENATE OVERSIGHT", "TRANSPARENCY DECREE 23:54", 9.0, 4.8, "#7a3b42"),
      0,
      -9.4,
      803,
      0,
      0.12,
    ),
    put(desk(7.6, 2.6, 2.6, false), 0, -5.0, 804, 0, 0.18),
    put(lamp(), -9.6, -5.2, 805, 0, 0.24),
    put(lamp(), 9.6, -5.2, 806, 0, 0.26),
  ],
};

function createPropMesh(p: PropPlacement, paper: PaperTextures, mood: MoodId): THREE.Object3D {
  const s = p.spec;
  switch (s.kind) {
    case "wall":
      return buildWallPartition(paper, p.seed, s);
    case "board":
      return buildNoticeBoard(paper, p.seed, s.headline, s.subline, s);
    case "desk":
      return buildOfficeDesk(paper, p.seed, s);
    case "rack":
      return buildServerRack(paper, p.seed, { ...s, alert: mood === "red-alert" });
    case "cabinet":
      return buildFilingCabinet(paper, p.seed, s);
    case "plant":
      return buildPottedPlant(paper, p.seed, s.scale);
    case "lamp":
      return buildLampPost(paper, p.seed, s.h);
    case "archive":
      return buildArchiveStack(paper, p.seed, s.scale);
  }
}

interface ActiveCharacterSlot {
  key: string;
  spec: StageCharacter;
  handle: HingeHandle;
  targetX: number;
  baseYaw: number;
  exiting: boolean;
}

interface AmbientParticle {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
  rain: boolean;
}

function positionPose(pos: StageCharacter["position"]): { targetX: number; baseYaw: number } {
  if (pos === "left") return { targetX: -6.4, baseYaw: 0.22 };
  if (pos === "right") return { targetX: 6.4, baseYaw: -0.22 };
  return { targetX: 0, baseYaw: 0 };
}

function particleColor(isRain: boolean, idx: number): string {
  if (isRain) return "#d9e6ee";
  return idx % 2 === 0 ? PAL.core : PAL.ochre;
}

function particleOrigin(isRain: boolean, i: number): { x: number; y: number; z: number } {
  const z = -5.5 + ((i * 37) % 11);
  if (isRain) return { x: ((i * 73) % 26) - 13, y: 2.4 + ((i * 19) % 70) / 10, z };
  const side = i % 2 === 0 ? -1 : 1;
  return { x: side * (6.8 + ((i * 29) % 70) / 10), y: 3.2 + ((i * 23) % 55) / 10, z };
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m instanceof THREE.MeshLambertMaterial) {
        m.map?.dispose();
        m.emissiveMap?.dispose();
      }
      m.dispose();
    }
  });
}

function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext();
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(
    dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
  );
  return /swiftshader|llvmpipe|software|basic render/i.test(gpu);
}

export class PapercraftDioramaEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private paper: PaperTextures;
  private lights: PaperLightsRig;
  private post: PaperPost;
  private groundMesh: THREE.Mesh;
  private roomGroup = new THREE.Group();
  private charGroup = new THREE.Group();
  private lifeGroup = new THREE.Group();

  private roomHinges: Array<{ handle: HingeHandle; swayAmp: number; x: number; z: number }> = [];
  private charSlots = new Map<string, ActiveCharacterSlot>();
  private particles: AmbientParticle[] = [];

  private currentBackdrop: BackdropId | null = null;
  private currentMood: MoodId = "normal";
  private audioEnabled = true;
  private reducedMotion = false;
  private pointerX = 0;
  private pointerY = 0;
  private smoothYaw = 0;
  private smoothPitch = 36;
  private elapsed = 0;
  private rafId = 0;
  private lastTs = 0;
  private disposed = false;
  private isSoftwareGl = false;
  private firstBackdropLoaded = false;
  private softwareDirty = true;

  private readonly target = new THREE.Vector3(0, 2.4, -2.4);
  private readonly baseDist = 35;

  constructor(container: HTMLElement) {
    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    this.isSoftwareGl = detectSoftwareGl(this.renderer);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#d9d1bf");
    this.camera = new THREE.PerspectiveCamera(27, w / h, 3, 220);
    this.updateCameraPose();

    this.paper = paperTextures(this.renderer, {
      color: PAL.stock,
      seed: 19,
      size: 512,
      unitsPerTile: 6,
      fibres: 1.0,
      mottle: 0.055,
    });
    this.lights = paperLights(this.scene, {
      target: this.target,
      keyDir: [-0.82, 0.94, 0.56],
      fillDir: [0.46, 0.52, 1.0],
      shadowExtent: 28,
      mapSize: this.isSoftwareGl ? 1024 : 2048,
      distance: 56,
    });
    enableSoftShadows(this.lights.key, {
      softness: 0.25,
      maxPenumbra: 1.15,
      minPenumbra: 0.02,
      blockerSamples: this.isSoftwareGl ? 4 : 10,
      filterSamples: this.isSoftwareGl ? 6 : 16,
    });
    this.post = new PaperPost(this.renderer, this.scene, this.camera, {
      focusBand: 0.4,
      ramp: 0.32,
      maxBlur: this.isSoftwareGl ? 8 : 13,
      nearGain: 1.45,
      farGain: 1.0,
      depthWeight: 0.78,
      taps: this.isSoftwareGl ? 10 : 24,
      greenDesat: 0.1,
      edgeLine: 0.24,
      ao: this.isSoftwareGl ? 0 : 1.0,
      aoRadius: 1.5,
      aoBias: 0.08,
      hazeStart: 26,
      hazeEnd: 82,
      grain: 0.008,
    });
    this.post.focus.copy(this.target);
    this.post.setSize(w, h);

    const groundGeo = new THREE.PlaneGeometry(130, 110);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundMesh = new THREE.Mesh(
      groundGeo,
      paperMaterial({ color: "#ffffff", normalMap: this.paper.normalMap, normalScale: 0.4 }),
    );
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh, this.roomGroup, this.charGroup, this.lifeGroup);

    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
  }

  setPointerNormalized(nx: number, ny: number): void {
    this.pointerX = Math.max(-1, Math.min(1, nx));
    this.pointerY = Math.max(-1, Math.min(1, ny));
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(320, width);
    const h = Math.max(240, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.post.setSize(w, h);
    this.markSoftwareDirty();
  }

  private markSoftwareDirty(): void {
    this.softwareDirty = true;
    if (this.isSoftwareGl && !this.disposed && this.rafId === 0) {
      this.rafId = window.requestAnimationFrame(this.loop);
    }
  }

  setMood(mood: MoodId): void {
    this.currentMood = mood;
    const preset = MOOD_PRESETS[mood];
    this.lights.key.color.set(preset.key);
    this.lights.key.intensity = preset.keyIntensity;
    this.lights.fill.color.set(preset.fill);
    this.lights.fill.intensity = preset.fillIntensity;
    this.lights.sky.color.set(preset.sky);
    this.lights.sky.groundColor.set(preset.ground);
    this.lights.sky.intensity = preset.skyIntensity;
    PAPER_LIGHT.leak.value.set(preset.leak);
    PAPER_LIGHT.wrap.value = preset.wrap;
    Object.assign(this.post.o, {
      aoTint: preset.aoTint,
      shadowTint: preset.shadowTint,
      haze: preset.haze,
      hazeAmount: preset.hazeAmount,
      exposure: preset.exposure,
      vignette: preset.vignette,
      vignetteColor: preset.vignetteColor,
    });
    this.post.apply();
    this.markSoftwareDirty();
  }

  setBackdrop(backdrop: BackdropId): void {
    if (this.currentBackdrop === backdrop) return;
    this.currentBackdrop = backdrop;
    this.scene.background = new THREE.Color(mixGroundBg(backdrop));

    const gMat = this.groundMesh.material as THREE.MeshLambertMaterial;
    gMat.map?.dispose();
    gMat.map = createOfficeGroundTexture(backdrop, this.paper, 41);
    gMat.needsUpdate = true;

    disposeObjectTree(this.roomGroup);
    this.roomGroup.clear();
    this.roomHinges = [];

    const instant = this.reducedMotion || this.isSoftwareGl || !this.firstBackdropLoaded;
    this.firstBackdropLoaded = true;

    for (const p of [...ROOM_LAYOUTS[backdrop], ...FOREGROUND_ARCHIVES]) {
      const h = hinge(createPropMesh(p, this.paper, this.currentMood), {
        at: new THREE.Vector3(p.x, 0, p.z),
        yaw: p.yaw,
        open: instant ? 1 : 0,
        size: 0.45,
        delay: p.delay,
      });
      if (!instant) h.set(1, p.delay);
      this.roomGroup.add(h.group);
      this.roomHinges.push({ handle: h, swayAmp: p.swayAmp, x: p.x, z: p.z });
    }

    this.rebuildAmbientLife(backdrop === "rooftop-rain");
    this.markSoftwareDirty();
    if (!instant) playRoomFlap(this.audioEnabled, `scene-${backdrop}`);
  }

  private upsertCharacter(ch: StageCharacter, instant: boolean): string {
    const key = `${ch.id}:${ch.pose}`;
    const { targetX, baseYaw } = positionPose(ch.position);
    const existing = this.charSlots.get(key);
    if (existing) {
      existing.spec = ch;
      existing.targetX = targetX;
      existing.baseYaw = baseYaw;
      existing.exiting = false;
      existing.handle.set(1, 0);
      return key;
    }
    const mesh = buildCharacterStandee(ch.id, ch.pose, this.paper, 500 + ch.id.length * 17);
    const h = hinge(mesh, {
      at: new THREE.Vector3(targetX, 0, -0.6),
      yaw: baseYaw,
      open: instant ? 1 : 0,
      size: 0.55,
      delay: 0.04,
    });
    if (!instant) h.set(1, 0.04);
    this.charGroup.add(h.group);
    this.charSlots.set(key, { key, spec: ch, handle: h, targetX, baseYaw, exiting: false });
    return key;
  }

  private retireCharacter(slot: ActiveCharacterSlot): void {
    if (this.isSoftwareGl) {
      disposeObjectTree(slot.handle.group);
      this.charGroup.remove(slot.handle.group);
      this.charSlots.delete(slot.key);
      return;
    }
    slot.exiting = true;
    slot.handle.set(0, 0);
  }

  setStage(characters: StageCharacter[]): void {
    const instant = this.reducedMotion || this.isSoftwareGl;
    const incomingKeys = new Set(characters.map((ch) => this.upsertCharacter(ch, instant)));
    for (const slot of this.charSlots.values()) {
      if (!incomingKeys.has(slot.key) && !slot.exiting) this.retireCharacter(slot);
    }
    this.markSoftwareDirty();
  }

  private rebuildAmbientLife(isRain: boolean): void {
    disposeObjectTree(this.lifeGroup);
    this.lifeGroup.clear();
    this.particles = [];
    const count = isRain ? 28 : 10;
    const geo = isRain ? new THREE.PlaneGeometry(0.08, 0.85) : new THREE.PlaneGeometry(0.14, 0.11);
    for (let i = 0; i < count; i++) {
      const mat = paperMaterial({ color: particleColor(isRain, i), side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo.clone(), mat);
      const { x, y, z } = particleOrigin(isRain, i);
      mesh.position.set(x, y, z);
      this.lifeGroup.add(mesh);
      const speed = isRain ? 5.5 + (i % 4) * 0.9 : 0.45 + (i % 3) * 0.18;
      this.particles.push({
        mesh,
        baseX: x,
        baseY: y,
        baseZ: z,
        speed,
        phase: i * 1.13,
        rain: isRain,
      });
    }
    geo.dispose();
  }

  private updateCameraPose(): void {
    const yawRad = THREE.MathUtils.degToRad(this.smoothYaw);
    const pitchRad = THREE.MathUtils.degToRad(this.smoothPitch);
    this.camera.position.set(
      this.target.x + Math.sin(yawRad) * Math.cos(pitchRad) * this.baseDist,
      this.target.y + Math.sin(pitchRad) * this.baseDist,
      this.target.z + Math.cos(yawRad) * Math.cos(pitchRad) * this.baseDist,
    );
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  private stepCharacters(dt: number): void {
    for (const [key, slot] of this.charSlots) {
      slot.handle.group.position.x +=
        (slot.targetX - slot.handle.group.position.x) * Math.min(1, dt * 7);
      const targetZ = slot.spec.speaking ? -0.1 : -1.0;
      slot.handle.group.position.z +=
        (targetZ - slot.handle.group.position.z) * Math.min(1, dt * 6);
      const idle = this.reducedMotion
        ? 0
        : Math.sin(this.elapsed * 1.6 + slot.targetX) * (slot.spec.speaking ? 0.035 : 0.015);
      slot.handle.group.rotation.y = slot.baseYaw + idle;
      slot.handle.update(dt);
      if (slot.exiting && slot.handle.p < 0.02) {
        disposeObjectTree(slot.handle.group);
        this.charGroup.remove(slot.handle.group);
        this.charSlots.delete(key);
      }
    }
  }

  private stepParticles(): void {
    for (const p of this.particles) {
      if (p.rain) {
        const y = p.baseY - ((this.elapsed * p.speed + p.phase) % 9.5);
        p.mesh.position.set(p.baseX, y < 0.2 ? y + 9.5 : y, p.baseZ);
      } else {
        p.mesh.position.set(
          p.baseX + Math.sin(this.elapsed * p.speed + p.phase) * 0.45,
          p.baseY + Math.cos(this.elapsed * p.speed * 0.7 + p.phase) * 0.28,
          p.baseZ,
        );
        p.mesh.rotation.z = this.elapsed * 0.4 + p.phase;
      }
    }
  }

  private renderSoftwareFrame(): void {
    if (!this.softwareDirty) return;
    this.softwareDirty = false;
    this.updateCameraPose();
    for (const item of this.roomHinges) item.handle.update(0.016);
    for (const slot of this.charSlots.values()) {
      slot.handle.group.position.set(slot.targetX, 0, slot.spec.speaking ? -0.1 : -1.0);
      slot.handle.group.rotation.y = slot.baseYaw;
      slot.handle.update(0.016);
    }
    this.post.render(this.elapsed);
  }

  private stepRoomHinges(dt: number): void {
    for (const item of this.roomHinges) {
      item.handle.update(dt);
      if (item.swayAmp > 0 && !this.reducedMotion) {
        item.handle.group.rotation.z = windSway(this.elapsed, item.x, item.z, {
          amp: item.swayAmp,
        });
      }
    }
  }

  private loop = (now: number): void => {
    this.rafId = 0;
    if (this.disposed) return;
    const dt = Math.max(0, Math.min(0.05, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsed += dt;

    if (this.isSoftwareGl) {
      this.renderSoftwareFrame();
      return;
    }

    this.rafId = window.requestAnimationFrame(this.loop);
    const targetYaw = this.reducedMotion ? 0 : this.pointerX * 2.6;
    const targetPitch = this.reducedMotion ? 36 : 36 - this.pointerY * 1.1;
    this.smoothYaw += (targetYaw - this.smoothYaw) * Math.min(1, dt * 5);
    this.smoothPitch += (targetPitch - this.smoothPitch) * Math.min(1, dt * 5);
    this.updateCameraPose();
    this.stepRoomHinges(dt);
    this.stepCharacters(dt);
    if (!this.reducedMotion) this.stepParticles();
    this.post.render(this.elapsed);
  };

  dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    disposeObjectTree(this.roomGroup);
    disposeObjectTree(this.charGroup);
    disposeObjectTree(this.lifeGroup);
    disposeObjectTree(this.groundMesh);
    this.post.dispose();
    this.paper.map.dispose();
    this.paper.normalMap.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
