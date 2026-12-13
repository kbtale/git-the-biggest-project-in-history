import type { BackdropId, StageCharacter } from "../vn/types";
import type { WalkField, WalkPos } from "./kit/paper-motion.js";
import { createRoomWalkField, ROOM_SPAWN, type RoomHotspot } from "./room-layouts";

export interface ExploreStepResult {
  moved: boolean;
  stepTick: boolean;
  nearby: RoomHotspot | null;
  arrivedHotspot: RoomHotspot | null;
  hopY: number;
  waddleZ: number;
}

const WALK_SPEED = 7.4;
const TARGET_ARRIVAL_DIST = 0.48;
const CLICK_SNAP_RADIUS = 2.0;

export class ExploreController {
  readonly pos: WalkPos = { x: ROOM_SPAWN.x, y: 0, z: ROOM_SPAWN.z };
  facingYaw = 0;
  walkPhase = 0;
  moving = false;

  private walkField: WalkField;
  private hotspots: RoomHotspot[] = [];
  private inputX = 0;
  private inputZ = 0;
  private target: { x: number; z: number; interactId?: string } | null = null;
  private lastStepHalf = 0;
  private lastNearbyId: string | null = null;

  constructor(backdrop: BackdropId, stage: StageCharacter[], hotspots: RoomHotspot[]) {
    this.walkField = createRoomWalkField(backdrop, stage);
    this.hotspots = hotspots;
  }

  reset(backdrop: BackdropId, stage: StageCharacter[], hotspots: RoomHotspot[]): void {
    this.walkField = createRoomWalkField(backdrop, stage);
    this.hotspots = hotspots;
    this.pos.x = ROOM_SPAWN.x;
    this.pos.y = 0;
    this.pos.z = ROOM_SPAWN.z;
    this.facingYaw = 0;
    this.walkPhase = 0;
    this.moving = false;
    this.inputX = 0;
    this.inputZ = 0;
    this.target = null;
    this.lastStepHalf = 0;
    this.lastNearbyId = null;
  }

  setHotspots(hotspots: RoomHotspot[]): void {
    this.hotspots = hotspots;
    this.lastNearbyId = this.findNearbyHotspot()?.id ?? null;
  }

  setInput(dx: number, dz: number): void {
    this.inputX = Math.max(-1, Math.min(1, dx));
    this.inputZ = Math.max(-1, Math.min(1, dz));
    if (this.inputX !== 0 || this.inputZ !== 0) {
      this.target = null;
    }
  }

  setTarget(x: number, z: number): RoomHotspot | null {
    const snapped = this.findNearestHotspot(x, z, CLICK_SNAP_RADIUS);
    if (snapped) {
      this.target = { x: snapped.x, z: snapped.z, interactId: snapped.id };
      return snapped;
    }
    this.target = { x, z };
    return null;
  }

  findNearbyHotspot(): RoomHotspot | null {
    return this.findNearestHotspot(this.pos.x, this.pos.z, Number.POSITIVE_INFINITY, true);
  }

  private findNearestHotspot(
    x: number,
    z: number,
    maxDist: number,
    useHotspotRadius = false,
  ): RoomHotspot | null {
    let best: RoomHotspot | null = null;
    let bestDist = maxDist;
    for (const h of this.hotspots) {
      const dist = Math.hypot(x - h.x, z - h.z);
      const limit = useHotspotRadius ? Math.min(maxDist, h.radius) : maxDist;
      if (dist <= limit && dist < bestDist) {
        best = h;
        bestDist = dist;
      }
    }
    return best;
  }

  private computeDesiredStep(dt: number): {
    dx: number;
    dz: number;
    arrivedHotspot: RoomHotspot | null;
  } {
    if (this.inputX !== 0 || this.inputZ !== 0) {
      const len = Math.hypot(this.inputX, this.inputZ) || 1;
      const dist = WALK_SPEED * dt;
      return {
        dx: (this.inputX / len) * dist,
        dz: (this.inputZ / len) * dist,
        arrivedHotspot: null,
      };
    }
    if (!this.target) return { dx: 0, dz: 0, arrivedHotspot: null };

    const tx = this.target.x - this.pos.x;
    const tz = this.target.z - this.pos.z;
    const d = Math.hypot(tx, tz);
    if (d <= TARGET_ARRIVAL_DIST) {
      const interactId = this.target.interactId;
      this.target = null;
      const arrived = interactId ? (this.hotspots.find((h) => h.id === interactId) ?? null) : null;
      return { dx: 0, dz: 0, arrivedHotspot: arrived };
    }
    const step = Math.min(d, WALK_SPEED * dt);
    return { dx: (tx / d) * step, dz: (tz / d) * step, arrivedHotspot: null };
  }

  step(dt: number): ExploreStepResult {
    const { dx, dz, arrivedHotspot } = this.computeDesiredStep(dt);
    let moved = false;
    if (dx !== 0 || dz !== 0) {
      moved = this.walkField.move(this.pos, dx, dz);
      if (!moved && this.target) {
        this.target = null;
      }
      if (moved) {
        const goalYaw = Math.max(-0.55, Math.min(0.55, dx * 2.2));
        this.facingYaw += (goalYaw - this.facingYaw) * Math.min(1, dt * 12);
      }
    } else {
      this.facingYaw *= Math.max(0, 1 - dt * 8);
    }

    this.moving = moved;
    let stepTick = false;
    if (moved) {
      this.walkPhase += dt * 14.5;
      const half = Math.floor(this.walkPhase / Math.PI);
      if (half !== this.lastStepHalf) {
        this.lastStepHalf = half;
        stepTick = true;
      }
    } else {
      this.walkPhase = 0;
      this.lastStepHalf = 0;
    }

    const nearby = this.findNearbyHotspot();
    this.lastNearbyId = nearby?.id ?? null;

    return {
      moved,
      stepTick,
      nearby,
      arrivedHotspot,
      hopY: moved ? Math.abs(Math.sin(this.walkPhase)) * 0.34 : 0,
      waddleZ: moved ? Math.sin(this.walkPhase) * 0.085 : 0,
    };
  }

  getNearbyId(): string | null {
    return this.lastNearbyId;
  }
}
