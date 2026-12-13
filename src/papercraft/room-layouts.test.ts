import { describe, expect, it } from "vitest";
import { ALL_VN_SCRIPTS, type BackdropId, type StageCharacter, type VnStep } from "../vn";
import {
  type BoundsXZ,
  boundsOverlap,
  CHARACTER_STAGE_SLOTS,
  CHARACTER_STAGE_Z,
  getPropBounds,
  type PropPlacement,
  ROOM_LAYOUTS,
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
});
