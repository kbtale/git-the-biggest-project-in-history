import * as THREE from "three";
import type { BackdropId, CharacterId, CharacterPose } from "../vn/types";

export interface AssetCacheBuilders {
  createGroundTexture: (backdrop: BackdropId) => THREE.CanvasTexture;
  createStandee: (id: CharacterId, pose: CharacterPose) => THREE.Object3D;
}

export function disposeObjectSubtree(root: THREE.Object3D): void {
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

export class PapercraftAssetCache {
  private readonly builders: AssetCacheBuilders;
  private readonly groundTextures = new Map<BackdropId, THREE.CanvasTexture>();
  private readonly standees = new Map<string, THREE.Object3D>();

  constructor(builders: AssetCacheBuilders) {
    this.builders = builders;
  }

  getGroundTexture(backdrop: BackdropId): THREE.CanvasTexture {
    const existing = this.groundTextures.get(backdrop);
    if (existing) return existing;
    const built = this.builders.createGroundTexture(backdrop);
    this.groundTextures.set(backdrop, built);
    return built;
  }

  getStandee(id: CharacterId, pose: CharacterPose): THREE.Object3D {
    const key = `${id}:${pose}`;
    const existing = this.standees.get(key);
    if (existing) {
      existing.parent?.remove(existing);
      return existing;
    }
    const built = this.builders.createStandee(id, pose);
    this.standees.set(key, built);
    return built;
  }

  get size(): { grounds: number; standees: number } {
    return { grounds: this.groundTextures.size, standees: this.standees.size };
  }

  dispose(): void {
    for (const tex of this.groundTextures.values()) tex.dispose();
    this.groundTextures.clear();
    for (const obj of this.standees.values()) {
      obj.parent?.remove(obj);
      disposeObjectSubtree(obj);
    }
    this.standees.clear();
  }
}
