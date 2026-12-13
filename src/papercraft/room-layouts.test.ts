import { describe, expect, it } from "vitest";
import {
  ALL_VN_SCRIPTS,
  type BackdropId,
  type StageCharacter,
  type VnExploreStep,
  type VnStep,
} from "../vn";
import { ExploreController } from "./explore-controller";
import {
  type BoundsXZ,
  boundsOverlap,
  CHARACTER_STAGE_SLOTS,
  CHARACTER_STAGE_Z,
  createRoomWalkField,
  getPropBounds,
  getQuestHotspots,
  getRoomHotspots,
  type PropPlacement,
  ROOM_HOTSPOTS,
  ROOM_LAYOUTS,
  ROOM_SPAWN,
} from "./room-layouts";

function characterBounds(pos: keyof typeof CHARACTER_STAGE_SLOTS, z: number): BoundsXZ {
  const { targetX } = CHARACTER_STAGE_SLOTS[pos];
  return { minX: targetX - 1.5, maxX: targetX + 1.5, minZ: z - 0.5, maxZ: z + 0.5 };
}

function assertStageHasNoDuplicateSlots(label: string, stage?: StageCharacter[]): void {
  if (!stage) return;
  const positions = new Set<string>();
  const ids = new Set<string>();
  for (const ch of stage) {
    expect(positions.has(ch.position), `${label}: duplicate position '${ch.position}'`).toBe(false);
    expect(ids.has(ch.id), `${label}: duplicate character '${ch.id}'`).toBe(false);
    positions.add(ch.position);
    ids.add(ch.id);
  }
}

function assertRoomPropsSeparated(roomName: BackdropId, props: PropPlacement[]): void {
  const boxes = props.map((p) => ({ seed: p.seed, kind: p.spec.kind, box: getPropBounds(p) }));
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    if (!a) continue;
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (!b) continue;
      expect(
        boundsOverlap(a.box, b.box, 0.1),
        `Room '${roomName}' prop overlap between ${a.kind}#${a.seed} and ${b.kind}#${b.seed}`,
      ).toBe(false);
    }
  }
}

function assertStepStagesValid(missionId: string, step: VnStep): void {
  assertStageHasNoDuplicateSlots(missionId, step.stage);
  if (step.kind !== "choice") return;
  for (const opt of step.options) {
    for (const reply of opt.reply) {
      assertStageHasNoDuplicateSlots(`${missionId}:${opt.id}`, reply.stage);
    }
  }
}

describe("papercraft room layouts and stage collision invariants", () => {
  it("keeps every prop pair strictly separated in all 8 rooms", () => {
    for (const [roomName, props] of Object.entries(ROOM_LAYOUTS) as Array<
      [BackdropId, PropPlacement[]]
    >) {
      assertRoomPropsSeparated(roomName, props);
    }
  });

  it("keeps all character stage slots completely clear of every room prop", () => {
    const slots = (
      Object.keys(CHARACTER_STAGE_SLOTS) as Array<keyof typeof CHARACTER_STAGE_SLOTS>
    ).flatMap((pos) => [
      { label: `${pos}:listening`, box: characterBounds(pos, CHARACTER_STAGE_Z.listening) },
      { label: `${pos}:speaking`, box: characterBounds(pos, CHARACTER_STAGE_Z.speaking) },
    ]);
    for (const [roomName, props] of Object.entries(ROOM_LAYOUTS) as Array<
      [BackdropId, PropPlacement[]]
    >) {
      for (const p of props) {
        const pBox = getPropBounds(p);
        for (const slot of slots) {
          expect(
            boundsOverlap(pBox, slot.box, 0.35),
            `Room '${roomName}' prop ${p.spec.kind}#${p.seed} crowds character slot ${slot.label}`,
          ).toBe(false);
        }
      }
    }
  });

  it("never places two characters in the same slot in any chapter script", () => {
    for (const script of ALL_VN_SCRIPTS) {
      assertStageHasNoDuplicateSlots(`${script.missionId}:initial`, script.initialStage);
      assertStageHasNoDuplicateSlots(`${script.missionId}:terminal`, script.terminal.stage);
      for (const step of [...script.intro, ...script.outro]) {
        assertStepStagesValid(script.missionId, step);
      }
    }
  });

  it("routes cleanly from spawn to every room and NPC hotspot across all 8 rooms", () => {
    const crowdedStage: StageCharacter[] = [
      { id: "maren", position: "left", pose: "calm" },
      { id: "trevor", position: "center", pose: "smug" },
      { id: "gate", position: "right", pose: "ominous" },
    ];
    for (const roomName of Object.keys(ROOM_LAYOUTS) as BackdropId[]) {
      const field = createRoomWalkField(roomName, crowdedStage);
      expect(
        field.surface(ROOM_SPAWN.x, ROOM_SPAWN.z),
        `Room '${roomName}' spawn is blocked`,
      ).not.toBeNull();
      const hotspots = getRoomHotspots(roomName, crowdedStage);
      expect(
        ROOM_HOTSPOTS[roomName].some((h) => h.action.kind === "deliver"),
        `Room '${roomName}' missing terminal workstation hotspot`,
      ).toBe(true);
      for (const h of hotspots) {
        const start = { x: ROOM_SPAWN.x, y: 0, z: ROOM_SPAWN.z };
        const result = field.route(start, [[h.x, h.z]], { near: 0.45 });
        expect(
          result.reached,
          `Room '${roomName}' hotspot '${h.id}' unreachable: ${result.blockedBy ?? "stuck"}`,
        ).toBe(1);
      }
    }
  });

  it("drives keyboard movement, click-to-walk arrival, and proximity hotspot triggers", () => {
    const stage: StageCharacter[] = [
      { id: "maren", position: "left", pose: "calm" },
      { id: "gate", position: "right", pose: "ominous" },
    ];
    const hotspots = getRoomHotspots("sub-basement", stage);
    const ctrl = new ExploreController("sub-basement", stage, hotspots);

    ctrl.setInput(0, -1);
    const stepRes = ctrl.step(0.2);
    expect(stepRes.moved).toBe(true);
    expect(ctrl.pos.z).toBeLessThan(ROOM_SPAWN.z);

    ctrl.setInput(0, 0);
    const workstation = hotspots.find((h) => h.action.kind === "deliver");
    expect(workstation).toBeDefined();
    if (!workstation) return;

    const snapped = ctrl.setTarget(workstation.x + 0.3, workstation.z - 0.2);
    expect(snapped?.id).toBe(workstation.id);

    let arrivedId: string | null = null;
    for (let i = 0; i < 120; i++) {
      const r = ctrl.step(0.05);
      if (r.arrivedHotspot) {
        arrivedId = r.arrivedHotspot.id;
        break;
      }
    }
    expect(arrivedId).toBe(workstation.id);
    expect(ctrl.findNearbyHotspot()?.id).toBe(workstation.id);
  });

  function assertExploreQuestRoute(
    missionId: string,
    backdrop: BackdropId,
    stage: StageCharacter[],
    step: VnExploreStep,
  ): void {
    const lockedSpots = getQuestHotspots(backdrop, stage, step, new Set());
    const deliverId = step.deliverHotspotId ?? "workstation";
    const lockedWorkstation = lockedSpots.find((h) => h.id === deliverId);
    const pickupSpot = lockedSpots.find((h) => h.id === step.pickup.hotspotId);

    expect(lockedWorkstation?.action.kind).toBe("locked");
    expect(lockedWorkstation?.markerStyle).toBe("locked");
    expect(pickupSpot?.action.kind).toBe("pickup");
    expect(pickupSpot?.markerStyle).toBe("clue");

    for (const clue of step.clueOverrides ?? []) {
      expect(
        lockedSpots.some((h) => h.id === clue.hotspotId),
        `${missionId}: missing clue hotspot '${clue.hotspotId}'`,
      ).toBe(true);
    }
    if (step.bonusPickup) {
      const bonusSpot = lockedSpots.find((h) => h.id === step.bonusPickup?.hotspotId);
      expect(bonusSpot?.action.kind).toBe("pickup");
    }

    const unlockedSpots = getQuestHotspots(backdrop, stage, step, new Set([step.pickup.hotspotId]));
    const unlockedWorkstation = unlockedSpots.find((h) => h.id === deliverId);
    expect(unlockedWorkstation?.action.kind).toBe("deliver");
    expect(unlockedWorkstation?.markerStyle).toBe("objective");

    if (!pickupSpot || !unlockedWorkstation) return;
    const field = createRoomWalkField(backdrop, stage);
    const walk = field.route(
      { x: ROOM_SPAWN.x, y: 0, z: ROOM_SPAWN.z },
      [
        [pickupSpot.x, pickupSpot.z],
        [unlockedWorkstation.x, unlockedWorkstation.z],
      ],
      { near: 0.5 },
    );
    expect(walk.reached, `${missionId} quest route failed: ${walk.blockedBy ?? "stuck"}`).toBe(2);
  }

  function assertScriptExploreRoutes(script: (typeof ALL_VN_SCRIPTS)[number]): void {
    let backdrop = script.initialBackdrop;
    let stage = script.initialStage;
    for (const step of script.intro) {
      if (step.backdrop) backdrop = step.backdrop;
      if (step.stage) stage = step.stage;
      if (step.kind === "explore") {
        assertExploreQuestRoute(script.missionId, backdrop, stage, step);
      }
    }
  }

  it("validates every story explore quest route from spawn -> pickup -> workstation", () => {
    for (const script of ALL_VN_SCRIPTS) {
      assertScriptExploreRoutes(script);
    }
  });
});
