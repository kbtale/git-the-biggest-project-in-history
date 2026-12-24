import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { PapercraftAssetCache } from "./asset-cache";

describe("PapercraftAssetCache", () => {
  it("caches ground textures per backdrop and disposes them once", () => {
    const texA = { dispose: vi.fn() } as unknown as THREE.CanvasTexture;
    const texB = { dispose: vi.fn() } as unknown as THREE.CanvasTexture;
    const createGroundTexture = vi
      .fn()
      .mockImplementation((backdrop: string) => (backdrop === "lobby" ? texA : texB));
    const createStandee = vi.fn(() => new THREE.Group());

    const cache = new PapercraftAssetCache({ createGroundTexture, createStandee });
    expect(cache.getGroundTexture("lobby")).toBe(texA);
    expect(cache.getGroundTexture("lobby")).toBe(texA);
    expect(cache.getGroundTexture("boardroom")).toBe(texB);
    expect(createGroundTexture).toHaveBeenCalledTimes(2);
    expect(cache.size.grounds).toBe(2);

    cache.dispose();
    expect(texA.dispose).toHaveBeenCalledTimes(1);
    expect(texB.dispose).toHaveBeenCalledTimes(1);
    expect(cache.size.grounds).toBe(0);
  });

  it("caches standees by character id and pose, detaching before reuse", () => {
    const createGroundTexture = vi.fn(
      () => ({ dispose: vi.fn() }) as unknown as THREE.CanvasTexture,
    );
    const createStandee = vi.fn(() => {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshBasicMaterial();
      const mesh = new THREE.Mesh(geo, mat);
      const group = new THREE.Group();
      group.add(mesh);
      return group;
    });

    const cache = new PapercraftAssetCache({ createGroundTexture, createStandee });
    const first = cache.getStandee("maren", "calm");
    const annoyed = cache.getStandee("maren", "annoyed");
    expect(first).not.toBe(annoyed);

    const parent = new THREE.Group();
    parent.add(first);
    const reused = cache.getStandee("maren", "calm");
    expect(reused).toBe(first);
    expect(reused.parent).toBeNull();
    expect(createStandee).toHaveBeenCalledTimes(2);

    const mesh = first.children[0] as THREE.Mesh;
    const geoDispose = vi.spyOn(mesh.geometry, "dispose");
    const matDispose = vi.spyOn(mesh.material as THREE.Material, "dispose");
    cache.dispose();
    expect(geoDispose).toHaveBeenCalledTimes(1);
    expect(matDispose).toHaveBeenCalledTimes(1);
    expect(cache.size.standees).toBe(0);
  });
});
