import * as THREE from "three";
import { disposeObjectSubtree } from "./asset-cache";
import type { DioramaGitFxKind } from "./git-fx";
import type { HingeHandle } from "./kit/paperkit-3d.js";
import { paperMaterial } from "./kit/paperkit-3d.js";
import { HEAVIG_PALETTE } from "./office-art";

interface FxSlip {
  obj: THREE.Object3D;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  floorY: number;
  spinX: number;
  spinZ: number;
  age: number;
  maxAge: number;
}

interface RoomHingeRef {
  handle: HingeHandle;
  x: number;
}

const PAL = HEAVIG_PALETTE;

function makeCard(color: string, w: number, h: number, stripeColor?: string): THREE.Object3D {
  const holder = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    paperMaterial({ color, side: THREE.DoubleSide }),
  );
  base.castShadow = true;
  holder.add(base);
  if (stripeColor) {
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.82, h * 0.2),
      paperMaterial({ color: stripeColor, side: THREE.DoubleSide }),
    );
    stripe.position.set(0, h * 0.22, 0.015);
    holder.add(stripe);
  }
  return holder;
}

export class DioramaGitFxAnimator {
  readonly group = new THREE.Group();
  private slips: FxSlip[] = [];
  private alarmTimer = 0;

  private pushSlip(slip: Omit<FxSlip, "age">): void {
    this.group.add(slip.obj);
    this.slips.push({ ...slip, age: 0 });
  }

  private spawnCommitCard(): void {
    const card = makeCard(PAL.core, 0.9, 0.62, PAL.terracotta);
    card.position.set(0, 4.8, -1.6);
    card.rotation.set(-0.35, 0.15, -0.1);
    this.pushSlip({
      obj: card,
      vx: 0,
      vy: -0.6,
      vz: 0.15,
      gravity: -5.4,
      floorY: 1.15,
      spinX: 0.6,
      spinZ: 0.8,
      maxAge: 1.8,
    });
  }

  private spawnStashFolder(): void {
    const folder = makeCard(PAL.ochre, 0.95, 0.65, PAL.core);
    folder.position.set(0, 1.9, -1.4);
    folder.rotation.set(-0.2, 0.1, 0);
    this.pushSlip({
      obj: folder,
      vx: 2.4,
      vy: 0.25,
      vz: -0.1,
      gravity: -0.6,
      floorY: 1.1,
      spinX: 0.2,
      spinZ: -0.45,
      maxAge: 1.1,
    });
  }

  private spawnConflictAlarm(): void {
    this.alarmTimer = 0.95;
    for (let i = 0; i < 4; i += 1) {
      const spark = makeCard(PAL.terracotta, 0.36, 0.28);
      const side = i % 2 === 0 ? -1 : 1;
      spark.position.set(side * (0.4 + i * 0.25), 1.6, -1.5);
      this.pushSlip({
        obj: spark,
        vx: side * (1.2 + i * 0.35),
        vy: 3.4 + (i % 2) * 0.8,
        vz: 0.4 - i * 0.2,
        gravity: -7.5,
        floorY: 0.2,
        spinX: 2.6,
        spinZ: side * 4.4,
        maxAge: 1.05,
      });
    }
  }

  private spawnResetSweep(): void {
    for (let i = 0; i < 5; i += 1) {
      const slip = makeCard(i % 2 === 0 ? PAL.core : PAL.stock, 0.56, 0.38);
      slip.position.set(0.4 - i * 0.25, 1.8 + (i % 2) * 0.2, -1.4);
      this.pushSlip({
        obj: slip,
        vx: -3.2 - i * 0.45,
        vy: 1.4 + (i % 3) * 0.35,
        vz: 0.3 - i * 0.12,
        gravity: -5.8,
        floorY: 0.15,
        spinX: 2.2,
        spinZ: -5.0,
        maxAge: 1.15,
      });
    }
  }

  private spawnReflogRescue(): void {
    for (let i = 0; i < 5; i += 1) {
      const slip = makeCard(PAL.amberGlow, 0.58, 0.4, PAL.core);
      slip.position.set(-3.2 + i * 0.2, 0.25, -1.6 + (i % 2) * 0.18);
      this.pushSlip({
        obj: slip,
        vx: 2.2 + i * 0.25,
        vy: 2.6 + (i % 3) * 0.3,
        vz: 0.08,
        gravity: -2.2,
        floorY: 0.25,
        spinX: -1.4,
        spinZ: 2.8,
        maxAge: 1.3,
      });
    }
  }

  private spawnBranchSplit(): void {
    const colors = [PAL.mossLight, PAL.teal];
    const dirs = [-1, 1];
    for (let i = 0; i < 2; i += 1) {
      const dir = dirs[i] ?? 1;
      const card = makeCard(colors[i] ?? PAL.teal, 0.72, 0.48, PAL.core);
      card.position.set(0, 2.2, -1.5);
      this.pushSlip({
        obj: card,
        vx: dir * 2.1,
        vy: 1.8,
        vz: 0.15,
        gravity: -3.8,
        floorY: 0.9,
        spinX: 0.9,
        spinZ: dir * -2.2,
        maxAge: 1.25,
      });
    }
  }

  trigger(kind: DioramaGitFxKind, reducedMotion: boolean): void {
    if (reducedMotion) return;
    switch (kind) {
      case "commit-card":
        this.spawnCommitCard();
        return;
      case "stash-folder":
        this.spawnStashFolder();
        return;
      case "conflict-alarm":
        this.spawnConflictAlarm();
        return;
      case "reset-sweep":
        this.spawnResetSweep();
        return;
      case "reflog-rescue":
        this.spawnReflogRescue();
        return;
      case "branch-split":
        this.spawnBranchSplit();
        return;
    }
  }

  private updateAlarm(
    dt: number,
    roomHinges: readonly RoomHingeRef[],
    keyLight: THREE.DirectionalLight,
    baseKeyIntensity: number,
  ): boolean {
    if (this.alarmTimer <= 0) return false;
    this.alarmTimer = Math.max(0, this.alarmTimer - dt);
    if (this.alarmTimer === 0) {
      keyLight.intensity = baseKeyIntensity;
      for (const item of roomHinges) {
        item.handle.group.position.x = item.x;
      }
      return true;
    }
    const pulse = Math.sin(this.alarmTimer * 28);
    keyLight.intensity = baseKeyIntensity + pulse * 0.75;
    const jitterX = pulse * 0.08;
    for (const item of roomHinges) {
      item.handle.group.position.x = item.x + jitterX;
    }
    return true;
  }

  step(
    dt: number,
    roomHinges: readonly RoomHingeRef[],
    keyLight: THREE.DirectionalLight,
    baseKeyIntensity: number,
  ): boolean {
    let active = this.updateAlarm(dt, roomHinges, keyLight, baseKeyIntensity);
    if (this.slips.length === 0) return active;

    const kept: FxSlip[] = [];
    for (const s of this.slips) {
      s.age += dt;
      if (s.age >= s.maxAge) {
        disposeObjectSubtree(s.obj);
        this.group.remove(s.obj);
        continue;
      }
      s.vy += s.gravity * dt;
      s.obj.position.x += s.vx * dt;
      s.obj.position.y = Math.max(s.floorY, s.obj.position.y + s.vy * dt);
      s.obj.position.z += s.vz * dt;
      if (s.obj.position.y > s.floorY) {
        s.obj.rotation.x += s.spinX * dt;
        s.obj.rotation.z += s.spinZ * dt;
      }
      const remainingRatio = Math.max(0.15, (s.maxAge - s.age) / 0.35);
      if (s.maxAge - s.age < 0.35) s.obj.scale.setScalar(remainingRatio);
      kept.push(s);
    }
    this.slips = kept;
    active = true;
    return active;
  }

  dispose(): void {
    disposeObjectSubtree(this.group);
    this.group.clear();
    this.slips = [];
    this.alarmTimer = 0;
  }
}
