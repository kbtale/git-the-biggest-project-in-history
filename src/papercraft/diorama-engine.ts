import * as THREE from "three";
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
import { playPaperFlap } from "./paper-audio";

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

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshLambertMaterial) {
          m.map?.dispose();
          m.emissiveMap?.dispose();
        }
        m.dispose();
      }
    }
  });
}

export class PapercraftDioramaEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private paper: PaperTextures;
  private lights: PaperLightsRig;
  private post: PaperPost;

  private groundMesh: THREE.Mesh;
  private roomGroup: THREE.Group;
  private charGroup: THREE.Group;
  private lifeGroup: THREE.Group;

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

    const gl = this.renderer.getContext();
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const gpuName = String(
      dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    this.isSoftwareGl = /swiftshader|llvmpipe|software|basic render/i.test(gpuName);

    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#d9d1bf");

    this.camera = new THREE.PerspectiveCamera(27, w / h, 3, 220);
    this.updateCameraPose();

    this.paper = paperTextures(this.renderer, {
      color: HEAVIG_PALETTE.stock,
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
    const groundMat = paperMaterial({
      color: "#ffffff",
      normalMap: this.paper.normalMap,
      normalScale: 0.4,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    this.roomGroup = new THREE.Group();
    this.charGroup = new THREE.Group();
    this.lifeGroup = new THREE.Group();
    this.scene.add(this.roomGroup, this.charGroup, this.lifeGroup);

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

    this.post.o.aoTint = preset.aoTint;
    this.post.o.shadowTint = preset.shadowTint;
    this.post.o.haze = preset.haze;
    this.post.o.hazeAmount = preset.hazeAmount;
    this.post.o.exposure = preset.exposure;
    this.post.o.vignette = preset.vignette;
    this.post.o.vignetteColor = preset.vignetteColor;
    this.post.apply();
    this.markSoftwareDirty();
  }

  setBackdrop(backdrop: BackdropId): void {
    if (this.currentBackdrop === backdrop) return;
    this.currentBackdrop = backdrop;

    const bg = mixGroundBg(backdrop);
    this.scene.background = new THREE.Color(bg);

    const gMat = this.groundMesh.material as THREE.MeshLambertMaterial;
    gMat.map?.dispose();
    gMat.map = createOfficeGroundTexture(backdrop, this.paper, 41);
    gMat.needsUpdate = true;

    disposeObjectTree(this.roomGroup);
    this.roomGroup.clear();
    this.roomHinges = [];

    const instantOpen = this.reducedMotion || this.isSoftwareGl || !this.firstBackdropLoaded;
    this.firstBackdropLoaded = true;

    const addProp = (
      obj: THREE.Object3D,
      x: number,
      z: number,
      opts: { yaw?: number; delay?: number; size?: number; swayAmp?: number } = {},
    ) => {
      const h = hinge(obj, {
        at: new THREE.Vector3(x, 0, z),
        yaw: opts.yaw ?? 0,
        open: instantOpen ? 1 : 0,
        size: opts.size ?? 0.45,
        delay: opts.delay ?? 0,
      });
      if (!instantOpen) {
        h.set(1, opts.delay ?? 0);
      }
      this.roomGroup.add(h.group);
      this.roomHinges.push({ handle: h, swayAmp: opts.swayAmp ?? 0, x, z });
    };

    if (backdrop === "lobby") {
      addProp(
        buildWallPartition(this.paper, 101, { w: 12, h: 7.8, windows: true, color: "#d4cbb8" }),
        -7.2,
        -10.5,
        { yaw: 0.14, delay: 0.05 },
      );
      addProp(
        buildWallPartition(this.paper, 102, { w: 12, h: 7.8, windows: true, color: "#d4cbb8" }),
        7.2,
        -10.5,
        { yaw: -0.14, delay: 0.09 },
      );
      addProp(
        buildNoticeBoard(this.paper, 103, "HEAVIG CORP", "PROJECT PROVIDENCE", {
          w: 8.2,
          h: 4.8,
          accent: HEAVIG_PALETTE.tealDeep,
        }),
        0,
        -9.2,
        { delay: 0.12 },
      );
      addProp(buildOfficeDesk(this.paper, 104, { w: 6.4, d: 2.6, h: 2.2 }), 0, -5.2, {
        delay: 0.18,
      });
      addProp(buildPottedPlant(this.paper, 105, { scale: 1.15 }), -7.8, -5.0, {
        yaw: 0.78,
        delay: 0.22,
        swayAmp: 0.025,
      });
      addProp(buildPottedPlant(this.paper, 106, { scale: 1.05 }), 8.0, -5.2, {
        yaw: -0.78,
        delay: 0.25,
        swayAmp: 0.025,
      });
      addProp(buildLampPost(this.paper, 107), -11.2, -2.6, { delay: 0.28, swayAmp: 0.01 });
      addProp(buildLampPost(this.paper, 108), 11.2, -2.6, { delay: 0.3, swayAmp: 0.01 });
    } else if (backdrop === "sub-basement") {
      addProp(
        buildWallPartition(this.paper, 201, { w: 11, h: 7.2, windows: false, color: "#cdc6b4" }),
        -7.5,
        -10.5,
        { yaw: 0.12, delay: 0.04 },
      );
      addProp(
        buildWallPartition(this.paper, 202, { w: 11, h: 7.2, windows: false, color: "#cdc6b4" }),
        7.5,
        -10.5,
        { yaw: -0.12, delay: 0.07 },
      );
      addProp(
        buildNoticeBoard(this.paper, 203, "SUB-BASEMENT B", "00 DAYS SINCE FORCE PUSH", {
          w: 8.6,
          h: 4.5,
          accent: HEAVIG_PALETTE.terracotta,
        }),
        0,
        -9.4,
        { delay: 0.11 },
      );
      addProp(buildServerRack(this.paper, 204), -9.6, -6.2, { yaw: 0.28, delay: 0.15 });
      addProp(buildServerRack(this.paper, 205), 9.6, -6.2, { yaw: -0.28, delay: 0.18 });
      addProp(buildOfficeDesk(this.paper, 206, { w: 5.2, d: 2.5, h: 2.1 }), -3.8, -5.2, {
        yaw: 0.1,
        delay: 0.21,
      });
      addProp(buildFilingCabinet(this.paper, 207), 5.0, -5.8, { yaw: -0.18, delay: 0.24 });
      addProp(buildFilingCabinet(this.paper, 208, { color: HEAVIG_PALETTE.teal }), 7.4, -5.2, {
        yaw: -0.22,
        delay: 0.27,
      });
      addProp(buildPottedPlant(this.paper, 209, { scale: 0.95 }), -11.4, -1.8, {
        yaw: 0.78,
        delay: 0.3,
        swayAmp: 0.024,
      });
      addProp(buildLampPost(this.paper, 210), 11.4, -2.0, {
        yaw: -0.45,
        delay: 0.32,
        swayAmp: 0.01,
      });
    } else if (backdrop === "boardroom") {
      addProp(
        buildWallPartition(this.paper, 301, { w: 12, h: 7.6, windows: true, color: "#d6cab5" }),
        -6.8,
        -10.6,
        { yaw: 0.1, delay: 0.05 },
      );
      addProp(
        buildWallPartition(this.paper, 302, { w: 12, h: 7.6, windows: true, color: "#d6cab5" }),
        6.8,
        -10.6,
        { yaw: -0.1, delay: 0.08 },
      );
      addProp(
        buildNoticeBoard(this.paper, 303, "FLOOR 42 SYNERGY", "Q4 HYPE +4200%", {
          w: 7.8,
          h: 4.5,
          accent: HEAVIG_PALETTE.ochre,
        }),
        0,
        -9.3,
        { delay: 0.12 },
      );
      addProp(
        buildOfficeDesk(this.paper, 304, { w: 8.4, d: 3.4, h: 2.0, withMonitor: false }),
        0,
        -4.8,
        { delay: 0.18 },
      );
      addProp(buildPottedPlant(this.paper, 305, { scale: 1.2 }), -9.4, -5.8, {
        yaw: 0.78,
        delay: 0.22,
        swayAmp: 0.022,
      });
      addProp(buildPottedPlant(this.paper, 306, { scale: 1.1 }), 9.4, -5.8, {
        yaw: -0.78,
        delay: 0.25,
        swayAmp: 0.022,
      });
    } else if (backdrop === "server-vault") {
      for (let i = 0; i < 6; i++) {
        const x = -11.5 + i * 4.6;
        const z = i === 2 || i === 3 ? -9.5 : -6.6;
        addProp(
          buildServerRack(this.paper, 401 + i, {
            h: i % 2 === 0 ? 6.6 : 5.8,
            alert: this.currentMood === "red-alert",
          }),
          x,
          z,
          { yaw: x < 0 ? 0.22 : -0.22, delay: 0.05 + i * 0.04 },
        );
      }
      addProp(buildOfficeDesk(this.paper, 410, { w: 4.6, d: 2.3, h: 2.0 }), 0, -5.6, {
        delay: 0.28,
      });
      addProp(buildLampPost(this.paper, 411), -10.8, -1.8, { delay: 0.32 });
      addProp(buildLampPost(this.paper, 412), 10.8, -1.8, { delay: 0.34 });
    } else if (backdrop === "keynote-stage") {
      addProp(
        buildNoticeBoard(this.paper, 501, "PROVIDENCE 365", "LIVE INVESTOR KEYNOTE", {
          w: 11.4,
          h: 6.2,
          accent: HEAVIG_PALETTE.tealDeep,
        }),
        0,
        -9.2,
        { delay: 0.08 },
      );
      addProp(
        buildOfficeDesk(this.paper, 502, { w: 3.4, d: 2.0, h: 2.6, withMonitor: true }),
        -4.2,
        -4.8,
        { yaw: 0.16, delay: 0.18 },
      );
      addProp(buildLampPost(this.paper, 503, { h: 6.4 }), -9.6, -5.8, { delay: 0.22 });
      addProp(buildLampPost(this.paper, 504, { h: 6.4 }), 9.6, -5.8, { delay: 0.24 });
      addProp(buildPottedPlant(this.paper, 505, { scale: 1.15 }), 9.2, -2.4, {
        yaw: -0.78,
        delay: 0.28,
        swayAmp: 0.02,
      });
    } else if (backdrop === "airport-feed") {
      addProp(
        buildNoticeBoard(this.paper, 601, "GATE B14 BOARDING", "FLIGHT NV-404 TO DESERT", {
          w: 9.2,
          h: 5.0,
          accent: HEAVIG_PALETTE.plum,
        }),
        0,
        -9.4,
        { delay: 0.08 },
      );
      addProp(
        buildFilingCabinet(this.paper, 602, { h: 3.2, color: HEAVIG_PALETTE.slate }),
        -7.8,
        -6.2,
        {
          yaw: 0.2,
          delay: 0.16,
        },
      );
      addProp(
        buildFilingCabinet(this.paper, 603, { h: 2.8, color: HEAVIG_PALETTE.terracotta }),
        7.8,
        -6.2,
        {
          yaw: -0.2,
          delay: 0.2,
        },
      );
      addProp(buildLampPost(this.paper, 604), -10.4, -2.5, { delay: 0.24 });
      addProp(buildLampPost(this.paper, 605), 10.4, -2.5, { delay: 0.26 });
    } else if (backdrop === "rooftop-rain") {
      addProp(buildServerRack(this.paper, 701, { w: 4.4, d: 3.0, h: 3.4 }), -8.6, -7.2, {
        yaw: 0.22,
        delay: 0.08,
      });
      addProp(buildServerRack(this.paper, 702, { w: 4.0, d: 2.8, h: 4.2 }), 8.8, -7.6, {
        yaw: -0.24,
        delay: 0.14,
      });
      addProp(buildLampPost(this.paper, 703, { h: 6.2 }), -4.6, -8.8, { delay: 0.18 });
      addProp(buildLampPost(this.paper, 704, { h: 6.2 }), 4.6, -8.8, { delay: 0.22 });
      addProp(buildPottedPlant(this.paper, 705, { scale: 1.05 }), -10.8, -2.2, {
        yaw: 0.78,
        delay: 0.26,
        swayAmp: 0.04,
      });
    } else {
      addProp(
        buildWallPartition(this.paper, 801, { w: 12, h: 7.8, windows: false, color: "#c9baa6" }),
        -7.4,
        -10.6,
        { yaw: 0.12, delay: 0.05 },
      );
      addProp(
        buildWallPartition(this.paper, 802, { w: 12, h: 7.8, windows: false, color: "#c9baa6" }),
        7.4,
        -10.6,
        { yaw: -0.12, delay: 0.08 },
      );
      addProp(
        buildNoticeBoard(this.paper, 803, "SENATE OVERSIGHT", "TRANSPARENCY DECREE 23:54", {
          w: 9.0,
          h: 4.8,
          accent: "#7a3b42",
        }),
        0,
        -9.4,
        { delay: 0.12 },
      );
      addProp(
        buildOfficeDesk(this.paper, 804, { w: 7.6, d: 2.6, h: 2.6, withMonitor: false }),
        0,
        -5.0,
        { delay: 0.18 },
      );
      addProp(buildLampPost(this.paper, 805), -9.6, -5.2, { delay: 0.24 });
      addProp(buildLampPost(this.paper, 806), 9.6, -5.2, { delay: 0.26 });
    }

    addProp(buildArchiveStack(this.paper, 901, { scale: 1.35 }), -13.2, 8.8, {
      yaw: 0.24,
      delay: 0.02,
    });
    addProp(buildArchiveStack(this.paper, 902, { scale: 1.25 }), 13.4, 9.0, {
      yaw: -0.26,
      delay: 0.03,
    });

    this.rebuildAmbientLife(backdrop === "rooftop-rain");
    this.markSoftwareDirty();
    playPaperFlap(this.audioEnabled, { size: 0.72, up: true, key: `scene-${backdrop}` });
  }

  setStage(characters: StageCharacter[]): void {
    const incomingKeys = new Set<string>();

    for (const ch of characters) {
      const slotKey = `${ch.id}:${ch.pose}`;
      incomingKeys.add(slotKey);
      const targetX = ch.position === "left" ? -6.4 : ch.position === "right" ? 6.4 : 0;
      const baseYaw = ch.position === "left" ? 0.22 : ch.position === "right" ? -0.22 : 0;
      const existing = this.charSlots.get(slotKey);

      if (existing) {
        existing.spec = ch;
        existing.targetX = targetX;
        existing.baseYaw = baseYaw;
        existing.exiting = false;
        existing.handle.set(1, 0);
      } else {
        const instantChar = this.reducedMotion || this.isSoftwareGl;
        const mesh = buildCharacterStandee(ch.id, ch.pose, this.paper, 500 + ch.id.length * 17);
        const h = hinge(mesh, {
          at: new THREE.Vector3(targetX, 0, -0.6),
          yaw: baseYaw,
          open: instantChar ? 1 : 0,
          size: 0.55,
          delay: 0.04,
        });
        if (!instantChar) {
          h.set(1, 0.04);
        }
        this.charGroup.add(h.group);
        this.charSlots.set(slotKey, {
          key: slotKey,
          spec: ch,
          handle: h,
          targetX,
          baseYaw,
          exiting: false,
        });
        playPaperFlap(this.audioEnabled, {
          size: 0.42,
          up: true,
          pan: targetX / 10,
          key: `char-in-${slotKey}`,
        });
      }
    }

    for (const slot of this.charSlots.values()) {
      if (!incomingKeys.has(slot.key) && !slot.exiting) {
        if (this.isSoftwareGl) {
          disposeObjectTree(slot.handle.group);
          this.charGroup.remove(slot.handle.group);
          this.charSlots.delete(slot.key);
        } else {
          slot.exiting = true;
          slot.handle.set(0, 0);
        }
      }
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
      const mat = paperMaterial({
        color: isRain ? "#d9e6ee" : i % 2 === 0 ? HEAVIG_PALETTE.core : HEAVIG_PALETTE.ochre,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo.clone(), mat);
      const rawX = ((i * 73) % 26) - 13;
      const bx = isRain ? rawX : (i % 2 === 0 ? -1 : 1) * (6.8 + ((i * 29) % 70) / 10);
      const by = isRain ? 2.4 + ((i * 19) % 70) / 10 : 3.2 + ((i * 23) % 55) / 10;
      const bz = -5.5 + ((i * 37) % 11);
      mesh.position.set(bx, by, bz);
      this.lifeGroup.add(mesh);
      this.particles.push({
        mesh,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        speed: isRain ? 5.5 + (i % 4) * 0.9 : 0.45 + (i % 3) * 0.18,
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

  private loop = (now: number): void => {
    this.rafId = 0;
    if (this.disposed) return;

    const rawDt = (now - this.lastTs) / 1000;
    this.lastTs = now;
    const dt = Math.max(0, Math.min(0.05, rawDt));
    this.elapsed += dt;

    if (this.isSoftwareGl) {
      if (!this.softwareDirty) return;
      this.softwareDirty = false;
      this.updateCameraPose();
      for (const item of this.roomHinges) {
        item.handle.update(0.016);
      }
      for (const slot of this.charSlots.values()) {
        slot.handle.group.position.x = slot.targetX;
        slot.handle.group.position.z = slot.spec.speaking ? -0.1 : -1.0;
        slot.handle.group.rotation.y = slot.baseYaw;
        slot.handle.update(0.016);
      }
      this.post.render(this.elapsed);
      return;
    }

    this.rafId = window.requestAnimationFrame(this.loop);

    const targetYaw = this.reducedMotion ? 0 : this.pointerX * 2.6;
    const targetPitch = this.reducedMotion ? 36 : 36 - this.pointerY * 1.1;
    this.smoothYaw += (targetYaw - this.smoothYaw) * Math.min(1, dt * 5);
    this.smoothPitch += (targetPitch - this.smoothPitch) * Math.min(1, dt * 5);
    this.updateCameraPose();

    for (const item of this.roomHinges) {
      if (!this.reducedMotion && item.swayAmp > 0) {
        item.handle.sway = windSway(this.elapsed, item.x, item.z, {
          heroHeight: 4.5,
          amp: item.swayAmp,
        });
      }
      item.handle.update(dt);
    }

    for (const [key, slot] of this.charSlots.entries()) {
      slot.handle.group.position.x +=
        (slot.targetX - slot.handle.group.position.x) * Math.min(1, dt * 7);
      const targetZ = slot.spec.speaking ? -0.1 : -1.0;
      slot.handle.group.position.z +=
        (targetZ - slot.handle.group.position.z) * Math.min(1, dt * 7);
      slot.handle.group.rotation.y +=
        (slot.baseYaw - slot.handle.group.rotation.y) * Math.min(1, dt * 7);

      if (!this.reducedMotion && slot.spec.speaking) {
        slot.handle.sway = Math.sin(this.elapsed * 3.1) * 0.022;
      } else {
        slot.handle.sway = 0;
      }
      const p = slot.handle.update(dt);
      if (slot.exiting && p <= 0.02) {
        disposeObjectTree(slot.handle.group);
        this.charGroup.remove(slot.handle.group);
        this.charSlots.delete(key);
      }
    }

    if (!this.reducedMotion) {
      for (const p of this.particles) {
        if (p.rain) {
          p.mesh.position.y -= p.speed * dt;
          p.mesh.position.x -= p.speed * 0.16 * dt;
          if (p.mesh.position.y < 0.2) {
            p.mesh.position.y = 9.5;
            p.mesh.position.x = p.baseX;
          }
          p.mesh.rotation.z = 0.18;
        } else {
          p.mesh.position.x = p.baseX + Math.sin(this.elapsed * p.speed + p.phase) * 0.9;
          p.mesh.position.y = p.baseY + Math.cos(this.elapsed * p.speed * 0.8 + p.phase) * 0.45;
          p.mesh.rotation.y = this.elapsed * 0.6 + p.phase;
          p.mesh.rotation.z = Math.sin(this.elapsed * 0.9 + p.phase) * 0.35;
        }
      }
    }

    this.post.render(this.elapsed);
  };

  dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    disposeObjectTree(this.roomGroup);
    disposeObjectTree(this.charGroup);
    disposeObjectTree(this.lifeGroup);
    this.groundMesh.geometry.dispose();
    const gMat = this.groundMesh.material as THREE.MeshLambertMaterial;
    gMat.map?.dispose();
    gMat.dispose();
    this.paper.map.dispose();
    this.paper.normalMap.dispose();
    this.post.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
