import * as THREE from "three";
import { playPaperClick, playRoomFlap } from "../audio/sound";
import type { BackdropId, MoodId, StageCharacter } from "../vn/types";
import { disposeObjectSubtree, PapercraftAssetCache } from "./asset-cache";
import { projectCalloutToViewport } from "./callout-projection";
import { ExploreController } from "./explore-controller";
import type { DioramaGitFxKind } from "./git-fx";
import { DioramaGitFxAnimator } from "./git-fx-animator";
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
  buildCharacterStandee,
  buildFilingCabinet,
  buildHotspotMarker,
  buildInternStandee,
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
import {
  CHARACTER_STAGE_SLOTS,
  CHARACTER_STAGE_Z,
  type HotspotMarkerStyle,
  type PropPlacement,
  ROOM_LAYOUTS,
  ROOM_SPAWN,
  type RoomHotspot,
} from "./room-layouts";

export type UiFramingMode = "center" | "dialogue" | "explore" | "elevated";

export interface ProjectedCallout {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  style: HotspotMarkerStyle;
}

interface BurstMote {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  vr: number;
  life: number;
}

const FRAMING_TARGET_Y: Record<UiFramingMode, number> = {
  center: 2.35,
  dialogue: 1.55,
  explore: 1.65,
  elevated: 0.15,
};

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

const PAL = HEAVIG_PALETTE;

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
  }
}

interface ActiveCharacterSlot {
  id: StageCharacter["id"];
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

function particleColor(isRain: boolean, idx: number): string {
  if (isRain) return "#d9e6ee";
  return idx % 2 === 0 ? PAL.core : PAL.ochre;
}

function particleOrigin(isRain: boolean, i: number): { x: number; y: number; z: number } {
  const z = -6.0 + ((i * 37) % 10);
  if (isRain) return { x: ((i * 73) % 26) - 13, y: 2.4 + ((i * 19) % 70) / 10, z };
  const side = i % 2 === 0 ? -1 : 1;
  return { x: side * (7.2 + ((i * 29) % 60) / 10), y: 3.4 + ((i * 23) % 50) / 10, z };
}

const SOFTWARE_GL_RE = /swiftshader|llvmpipe|software|basic render/i;
const IDLE_FRAME_INTERVAL = 1 / 24;
const IDLE_DELAY_MS = 500;

function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext();
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(
    dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
  );
  return SOFTWARE_GL_RE.test(gpu);
}

export class PapercraftDioramaEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private paper: PaperTextures;
  private assetCache: PapercraftAssetCache;
  private lights: PaperLightsRig;
  private post: PaperPost;
  private groundMesh: THREE.Mesh;
  private roomGroup = new THREE.Group();
  private charGroup = new THREE.Group();
  private exploreGroup = new THREE.Group();
  private lifeGroup = new THREE.Group();
  private fxAnimator = new DioramaGitFxAnimator();
  private baseKeyIntensity = MOOD_PRESETS.normal.keyIntensity;

  private roomHinges: Array<{ handle: HingeHandle; swayAmp: number; x: number; z: number }> = [];
  private charSlots = new Map<string, ActiveCharacterSlot>();
  private particles: AmbientParticle[] = [];

  private exploreActive = false;
  private exploreResetKey = "";
  private exploreStage: StageCharacter[] = [];
  private exploreCtrl: ExploreController | null = null;
  private internHinge: HingeHandle | null = null;
  private hotspotMarkers = new Map<string, THREE.Group>();
  private onNearbyHotspot: ((hotspot: RoomHotspot | null) => void) | null = null;
  private onInteractHotspot: ((hotspot: RoomHotspot) => void) | null = null;
  private onCalloutUpdate: ((callout: ProjectedCallout | null) => void) | null = null;
  private lastReportedNearbyId: string | null = null;
  private lastCalloutKey = "";
  private burstMotes: BurstMote[] = [];
  private readonly projVec = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private currentBackdrop: BackdropId | null = null;
  private currentMood: MoodId = "normal";
  private audioEnabled = true;
  private reducedMotion = false;
  private pointerX = 0;
  private pointerY = 0;
  private smoothYaw = 0;
  private smoothPitch = 34;
  private goalTargetX = 0;
  private smoothTargetX = 0;
  private goalTargetY = FRAMING_TARGET_Y.center;
  private smoothTargetY = FRAMING_TARGET_Y.center;
  private goalTargetZ = -3.2;
  private smoothTargetZ = -3.2;
  private elapsed = 0;
  private rafId = 0;
  private lastTs = 0;
  private disposed = false;
  private isSoftwareGl = false;
  private firstBackdropLoaded = false;
  private softwareDirty = true;
  private shadowDirty = true;
  private lastActiveTs = 0;
  private idleAccum = 0;

  private readonly target = new THREE.Vector3(0, FRAMING_TARGET_Y.center, -3.2);
  private readonly baseDist = 36;

  constructor(container: HTMLElement) {
    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    this.isSoftwareGl = detectSoftwareGl(this.renderer);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
    );
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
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
    this.assetCache = new PapercraftAssetCache({
      createGroundTexture: (backdrop) => createOfficeGroundTexture(backdrop, this.paper, 41),
      createStandee: (id, pose) =>
        buildCharacterStandee(id, pose, this.paper, 500 + id.length * 17),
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
    this.scene.add(
      this.groundMesh,
      this.roomGroup,
      this.charGroup,
      this.exploreGroup,
      this.lifeGroup,
      this.fxAnimator.group,
    );

    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.lastTs = performance.now();
    this.lastActiveTs = this.lastTs;
    this.loop(this.lastTs);
  }

  private onVisibilityChange = (): void => {
    if (this.disposed) return;
    if (document.hidden) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      return;
    }
    this.lastTs = performance.now();
    this.markActive();
    if (this.isSoftwareGl) {
      this.markSoftwareDirty();
    } else if (this.rafId === 0) {
      this.rafId = window.requestAnimationFrame(this.loop);
    }
  };

  private markActive(needsShadow = false): void {
    this.lastActiveTs = performance.now();
    this.idleAccum = 0;
    if (needsShadow) this.shadowDirty = true;
  }

  setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
  }

  setUiFraming(mode: UiFramingMode): void {
    this.goalTargetY = FRAMING_TARGET_Y[mode];
    if (this.reducedMotion || this.isSoftwareGl) {
      this.smoothTargetY = this.goalTargetY;
    }
    this.markActive();
    this.markSoftwareDirty();
  }

  setPointerNormalized(nx: number, ny: number): void {
    const nextX = Math.max(-1, Math.min(1, nx));
    const nextY = Math.max(-1, Math.min(1, ny));
    if (Math.abs(nextX - this.pointerX) > 0.002 || Math.abs(nextY - this.pointerY) > 0.002) {
      this.pointerX = nextX;
      this.pointerY = nextY;
      this.markActive();
    }
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(320, width);
    const h = Math.max(240, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.post.setSize(w, h);
    this.markActive(true);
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
    this.baseKeyIntensity = preset.keyIntensity;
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
    this.markActive();
    this.markSoftwareDirty();
  }

  setBackdrop(backdrop: BackdropId): void {
    if (this.currentBackdrop === backdrop) return;
    this.currentBackdrop = backdrop;
    this.scene.background = new THREE.Color(mixGroundBg(backdrop));

    const gMat = this.groundMesh.material as THREE.MeshLambertMaterial;
    gMat.map = this.assetCache.getGroundTexture(backdrop);
    gMat.needsUpdate = true;

    disposeObjectSubtree(this.roomGroup);
    this.roomGroup.clear();
    this.roomHinges = [];

    const instant = this.reducedMotion || this.isSoftwareGl || !this.firstBackdropLoaded;
    this.firstBackdropLoaded = true;

    for (const p of ROOM_LAYOUTS[backdrop]) {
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
    this.markActive(true);
    this.markSoftwareDirty();
    if (!instant) playRoomFlap(this.audioEnabled, `scene-${backdrop}`);
  }

  private swapCharacterMesh(slot: ActiveCharacterSlot, ch: StageCharacter, instant: boolean): void {
    slot.handle.pivot.clear();
    slot.handle.pivot.add(this.assetCache.getStandee(ch.id, ch.pose));
    if (!instant) {
      slot.handle.reset(0.9);
      slot.handle.set(1, 0);
    }
  }

  private upsertCharacter(ch: StageCharacter, instant: boolean): string {
    const { targetX, baseYaw } = CHARACTER_STAGE_SLOTS[ch.position];
    const existing = this.charSlots.get(ch.id);
    if (existing) {
      if (existing.spec.pose !== ch.pose) {
        this.swapCharacterMesh(existing, ch, instant);
      }
      existing.spec = ch;
      existing.targetX = targetX;
      existing.baseYaw = baseYaw;
      existing.exiting = false;
      existing.handle.set(1, 0);
      return ch.id;
    }
    const mesh = this.assetCache.getStandee(ch.id, ch.pose);
    const startZ = ch.speaking ? CHARACTER_STAGE_Z.speaking : CHARACTER_STAGE_Z.listening;
    const h = hinge(mesh, {
      at: new THREE.Vector3(targetX, 0, startZ),
      yaw: baseYaw,
      open: instant ? 1 : 0,
      size: 0.55,
      delay: 0.04,
    });
    if (!instant) h.set(1, 0.04);
    this.charGroup.add(h.group);
    this.charSlots.set(ch.id, { id: ch.id, spec: ch, handle: h, targetX, baseYaw, exiting: false });
    return ch.id;
  }

  private retireCharacter(slot: ActiveCharacterSlot): void {
    if (this.isSoftwareGl || this.reducedMotion) {
      slot.handle.pivot.clear();
      this.charGroup.remove(slot.handle.group);
      this.charSlots.delete(slot.id);
      return;
    }
    slot.exiting = true;
    slot.handle.set(0, 0);
  }

  setStage(characters: StageCharacter[]): void {
    this.exploreStage = characters;
    const instant = this.reducedMotion || this.isSoftwareGl;
    const incomingIds = new Set(characters.map((ch) => this.upsertCharacter(ch, instant)));
    for (const slot of this.charSlots.values()) {
      if (!incomingIds.has(slot.id) && !slot.exiting) this.retireCharacter(slot);
    }
    this.markActive(true);
    this.markSoftwareDirty();
  }

  setExploreCallbacks(
    onNearby: (hotspot: RoomHotspot | null) => void,
    onInteract: (hotspot: RoomHotspot) => void,
  ): void {
    this.onNearbyHotspot = onNearby;
    this.onInteractHotspot = onInteract;
  }

  setCalloutCallback(cb: ((callout: ProjectedCallout | null) => void) | null): void {
    this.onCalloutUpdate = cb;
    this.lastCalloutKey = "";
  }

  triggerGitFx(kind: DioramaGitFxKind): void {
    this.fxAnimator.trigger(kind, this.reducedMotion);
    this.markActive(true);
    this.markSoftwareDirty();
  }

  triggerPickupBurst(x: number, z: number): void {
    if (this.reducedMotion || !this.exploreActive) return;
    const palette = [PAL.ochre, PAL.terracotta, PAL.core, PAL.teal, PAL.amberGlow, PAL.mossLight];
    const geo = new THREE.PlaneGeometry(0.24, 0.18);
    for (let i = 0; i < 6; i++) {
      const mat = paperMaterial({
        color: palette[i % palette.length] ?? PAL.ochre,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo.clone(), mat);
      const angle = (i / 6) * Math.PI * 2 + 0.35;
      mesh.position.set(x, 1.35, z);
      mesh.rotation.set(i * 0.4, angle, i * 0.7);
      this.exploreGroup.add(mesh);
      this.burstMotes.push({
        mesh,
        vx: Math.cos(angle) * (1.5 + (i % 2) * 0.45),
        vy: 3.8 + (i % 3) * 0.6,
        vz: Math.sin(angle) * (1.2 + (i % 2) * 0.4),
        vr: (i % 2 === 0 ? 1 : -1) * 5.2,
        life: 1.15,
      });
    }
    geo.dispose();
    this.markActive();
    this.markSoftwareDirty();
  }

  private stepBurstMotes(dt: number): boolean {
    if (this.burstMotes.length === 0) return false;
    const remaining: BurstMote[] = [];
    for (const m of this.burstMotes) {
      m.life -= dt;
      if (m.life <= 0) {
        disposeObjectSubtree(m.mesh);
        this.exploreGroup.remove(m.mesh);
        continue;
      }
      m.vy -= 9.5 * dt;
      m.mesh.position.x += m.vx * dt;
      m.mesh.position.y = Math.max(0.08, m.mesh.position.y + m.vy * dt);
      m.mesh.position.z += m.vz * dt;
      m.mesh.rotation.x += m.vr * dt * 0.6;
      m.mesh.rotation.z += m.vr * dt;
      remaining.push(m);
    }
    this.burstMotes = remaining;
    return true;
  }

  private emitProjectedCallout(nearby: RoomHotspot | null): void {
    if (!this.onCalloutUpdate) return;
    if (!this.exploreActive || !nearby) {
      if (this.lastCalloutKey !== "") {
        this.lastCalloutKey = "";
        this.onCalloutUpdate(null);
      }
      return;
    }
    this.projVec.set(nearby.x, 3.3, nearby.z).project(this.camera);
    const width = this.renderer.domElement.clientWidth || window.innerWidth;
    const height = this.renderer.domElement.clientHeight || window.innerHeight;
    const pt = projectCalloutToViewport(
      this.projVec.x,
      this.projVec.y,
      this.projVec.z,
      width,
      height,
    );
    const key = pt.visible ? `${nearby.id}:${nearby.markerStyle}:${pt.x}:${pt.y}` : "";
    if (key === this.lastCalloutKey) return;
    this.lastCalloutKey = key;
    this.onCalloutUpdate(pt.visible ? { id: nearby.id, ...pt, style: nearby.markerStyle } : null);
  }

  private clearExploreScene(): void {
    disposeObjectSubtree(this.exploreGroup);
    this.exploreGroup.clear();
    this.hotspotMarkers.clear();
    this.burstMotes = [];
    this.internHinge = null;
    this.exploreCtrl = null;
    this.exploreResetKey = "";
    this.goalTargetX = 0;
    this.goalTargetZ = -3.2;
    this.lastReportedNearbyId = null;
    this.lastCalloutKey = "";
  }

  private rebuildHotspotMarkers(hotspots: RoomHotspot[]): void {
    for (const marker of this.hotspotMarkers.values()) {
      disposeObjectSubtree(marker);
      this.exploreGroup.remove(marker);
    }
    this.hotspotMarkers.clear();
    for (const h of hotspots) {
      const marker = buildHotspotMarker(h.markerStyle);
      marker.position.set(h.x, 0, h.z);
      this.hotspotMarkers.set(h.id, marker);
      this.exploreGroup.add(marker);
    }
  }

  setExploreMode(active: boolean, hotspots: RoomHotspot[], resetKey = ""): void {
    if (!active) {
      if (!this.exploreActive) return;
      this.exploreActive = false;
      this.clearExploreScene();
      this.onNearbyHotspot?.(null);
      this.onCalloutUpdate?.(null);
      this.markSoftwareDirty();
      return;
    }

    if (this.exploreActive && this.exploreCtrl && this.exploreResetKey === resetKey) {
      this.exploreCtrl.setHotspots(hotspots);
      this.rebuildHotspotMarkers(hotspots);
      const nearby = this.exploreCtrl.findNearbyHotspot();
      this.lastReportedNearbyId = nearby?.id ?? null;
      this.onNearbyHotspot?.(nearby);
      this.emitProjectedCallout(nearby);
      this.markSoftwareDirty();
      return;
    }

    this.exploreActive = true;
    this.clearExploreScene();
    this.exploreResetKey = resetKey;
    const backdrop = this.currentBackdrop ?? "sub-basement";
    this.exploreCtrl = new ExploreController(backdrop, this.exploreStage, hotspots);
    const instant = this.reducedMotion || this.isSoftwareGl;
    const intern = hinge(buildInternStandee(this.paper, 901), {
      at: new THREE.Vector3(ROOM_SPAWN.x, 0, ROOM_SPAWN.z),
      yaw: 0,
      open: instant ? 1 : 0,
      size: 0.44,
      delay: 0.02,
    });
    if (!instant) intern.set(1, 0.02);
    this.internHinge = intern;
    this.exploreGroup.add(intern.group);

    this.rebuildHotspotMarkers(hotspots);

    const nearby = this.exploreCtrl.findNearbyHotspot();
    this.lastReportedNearbyId = nearby?.id ?? null;
    this.onNearbyHotspot?.(nearby);
    this.markActive(true);
    this.markSoftwareDirty();
  }

  setMoveInput(dx: number, dz: number): void {
    if (!this.exploreActive || !this.exploreCtrl) return;
    this.exploreCtrl.setInput(dx, dz);
    this.markActive(true);
    if (this.isSoftwareGl && (dx !== 0 || dz !== 0)) {
      this.stepExplore(0.08);
      this.markSoftwareDirty();
    }
  }

  handleFloorClick(ndcX: number, ndcY: number): boolean {
    if (!this.exploreActive || !this.exploreCtrl) return false;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, hit)) return false;
    this.exploreCtrl.setTarget(hit.x, hit.z);
    this.markActive(true);
    playPaperClick(this.audioEnabled, 1.24, 0.04);
    if (this.isSoftwareGl) {
      for (let i = 0; i < 40; i++) {
        this.stepExplore(0.05);
        if (!this.exploreCtrl.moving) break;
      }
      this.markSoftwareDirty();
    }
    return true;
  }

  private updateHotspotMarkers(nearbyId: string | null): void {
    for (const [id, marker] of this.hotspotMarkers) {
      const active = id === nearbyId;
      const scale = active ? 1.16 : 1.0;
      marker.scale.x += (scale - marker.scale.x) * 0.2;
      marker.scale.z += (scale - marker.scale.z) * 0.2;
      const chevron = marker.getObjectByName("chevron");
      if (chevron && !this.reducedMotion) {
        chevron.position.y = 4.65 + Math.sin(this.elapsed * 3.4) * 0.22;
        chevron.rotation.y = this.elapsed * 1.4;
      }
    }
  }

  private stepExplore(dt: number): void {
    if (!this.exploreActive || !this.exploreCtrl || !this.internHinge) return;
    const res = this.exploreCtrl.step(dt);
    const { pos } = this.exploreCtrl;
    this.internHinge.group.position.set(pos.x, this.reducedMotion ? 0 : res.hopY, pos.z);
    this.internHinge.group.rotation.y = this.exploreCtrl.facingYaw;
    this.internHinge.group.rotation.z = this.reducedMotion ? 0 : res.waddleZ;
    this.internHinge.update(dt);

    this.goalTargetX = Math.max(-3.2, Math.min(3.2, pos.x * 0.34));
    this.goalTargetZ = -2.7 + pos.z * 0.14;
    if (res.moved) this.shadowDirty = true;
    if (res.stepTick && !this.reducedMotion) {
      playPaperClick(this.audioEnabled, 1.38, 0.028);
    }

    const nearbyId = res.nearby?.id ?? null;
    this.updateHotspotMarkers(nearbyId);
    if (nearbyId !== this.lastReportedNearbyId) {
      this.lastReportedNearbyId = nearbyId;
      this.onNearbyHotspot?.(res.nearby);
    }
    this.emitProjectedCallout(res.nearby);
    if (res.arrivedHotspot) {
      this.onInteractHotspot?.(res.arrivedHotspot);
    }
  }

  private rebuildAmbientLife(isRain: boolean): void {
    disposeObjectSubtree(this.lifeGroup);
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
    this.target.set(this.smoothTargetX, this.smoothTargetY, this.smoothTargetZ);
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

  private stepSingleCharacter(slot: ActiveCharacterSlot, dt: number): boolean {
    const prevX = slot.handle.group.position.x;
    const prevZ = slot.handle.group.position.z;
    slot.handle.group.position.x += (slot.targetX - prevX) * Math.min(1, dt * 7);
    const targetZ =
      this.exploreActive || !slot.spec.speaking
        ? CHARACTER_STAGE_Z.listening
        : CHARACTER_STAGE_Z.speaking;
    slot.handle.group.position.z += (targetZ - prevZ) * Math.min(1, dt * 6);
    const idle = this.reducedMotion
      ? 0
      : Math.sin(this.elapsed * 1.6 + slot.targetX) * (slot.spec.speaking ? 0.035 : 0.015);
    slot.handle.group.rotation.y = slot.baseYaw + idle;
    slot.handle.update(dt);
    const targetP = slot.exiting ? 0 : 1;
    return (
      Math.abs(slot.handle.p - targetP) > 0.004 ||
      Math.abs(slot.handle.group.position.x - prevX) > 0.002 ||
      Math.abs(slot.handle.group.position.z - prevZ) > 0.002
    );
  }

  private stepCharacters(dt: number): boolean {
    let moving = false;
    for (const [id, slot] of this.charSlots) {
      if (this.stepSingleCharacter(slot, dt)) moving = true;
      if (slot.exiting && slot.handle.p < 0.02) {
        slot.handle.pivot.clear();
        this.charGroup.remove(slot.handle.group);
        this.charSlots.delete(id);
        moving = true;
      }
    }
    return moving;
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
    this.smoothTargetX = this.goalTargetX;
    this.smoothTargetY = this.goalTargetY;
    this.smoothTargetZ = this.goalTargetZ;
    this.updateCameraPose();
    for (const item of this.roomHinges) item.handle.update(0.016);
    for (const slot of this.charSlots.values()) {
      const targetZ =
        this.exploreActive || !slot.spec.speaking
          ? CHARACTER_STAGE_Z.listening
          : CHARACTER_STAGE_Z.speaking;
      slot.handle.group.position.set(slot.targetX, 0, targetZ);
      slot.handle.group.rotation.y = slot.baseYaw;
      slot.handle.update(0.016);
    }
    this.internHinge?.update(0.016);
    if (this.exploreActive && this.exploreCtrl) {
      this.emitProjectedCallout(this.exploreCtrl.findNearbyHotspot());
    }
    if (this.shadowDirty) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    this.post.render(this.elapsed);
  }

  private stepRoomHinges(dt: number): boolean {
    let moving = false;
    for (const item of this.roomHinges) {
      item.handle.update(dt);
      if (Math.abs(item.handle.p - 1) > 0.004) moving = true;
      if (item.swayAmp > 0 && !this.reducedMotion) {
        item.handle.group.rotation.z = windSway(this.elapsed, item.x, item.z, {
          amp: item.swayAmp,
        });
      }
    }
    return moving;
  }

  private shouldThrottleIdle(now: number, dt: number): boolean {
    if (this.exploreActive || now - this.lastActiveTs <= IDLE_DELAY_MS) return false;
    const hingesSettled = this.roomHinges.every((item) => Math.abs(item.handle.p - 1) < 0.004);
    const charsSettled = [...this.charSlots.values()].every(
      (slot) => Math.abs(slot.handle.p - (slot.exiting ? 0 : 1)) < 0.004,
    );
    if (!hingesSettled || !charsSettled) return false;
    this.idleAccum += dt;
    if (this.idleAccum < IDLE_FRAME_INTERVAL) return true;
    this.idleAccum = 0;
    return false;
  }

  private loop = (now: number): void => {
    this.rafId = 0;
    if (this.disposed || document.hidden) return;
    const dt = Math.max(0, Math.min(0.05, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsed += dt;

    if (this.isSoftwareGl) {
      this.renderSoftwareFrame();
      return;
    }

    this.rafId = window.requestAnimationFrame(this.loop);
    if (this.shouldThrottleIdle(now, dt)) return;

    this.stepExplore(dt);
    const targetYaw = this.reducedMotion ? 0 : this.pointerX * 2.4;
    const targetPitch = this.reducedMotion ? 34 : 34 - this.pointerY * 1.0;
    this.smoothYaw += (targetYaw - this.smoothYaw) * Math.min(1, dt * 5);
    this.smoothPitch += (targetPitch - this.smoothPitch) * Math.min(1, dt * 5);
    this.smoothTargetX += (this.goalTargetX - this.smoothTargetX) * Math.min(1, dt * 5);
    this.smoothTargetY += (this.goalTargetY - this.smoothTargetY) * Math.min(1, dt * 6);
    this.smoothTargetZ += (this.goalTargetZ - this.smoothTargetZ) * Math.min(1, dt * 5);
    this.updateCameraPose();
    const roomMoving = this.stepRoomHinges(dt);
    const charsMoving = this.stepCharacters(dt);
    const burstMoving = this.stepBurstMotes(dt);
    const fxMoving = this.fxAnimator.step(
      dt,
      this.roomHinges,
      this.lights.key,
      this.baseKeyIntensity,
    );
    if (roomMoving || charsMoving || burstMoving || fxMoving) this.shadowDirty = true;
    if (!this.reducedMotion) this.stepParticles();
    if (this.shadowDirty) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    this.post.render(this.elapsed);
  };

  dispose(): void {
    this.disposed = true;
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    window.cancelAnimationFrame(this.rafId);
    for (const slot of this.charSlots.values()) slot.handle.pivot.clear();
    this.charSlots.clear();
    disposeObjectSubtree(this.roomGroup);
    disposeObjectSubtree(this.exploreGroup);
    disposeObjectSubtree(this.lifeGroup);
    this.fxAnimator.dispose();
    const gMat = this.groundMesh.material as THREE.MeshLambertMaterial;
    gMat.map = null;
    disposeObjectSubtree(this.groundMesh);
    this.assetCache.dispose();
    this.post.dispose();
    this.paper.map.dispose();
    this.paper.normalMap.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
