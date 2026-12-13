import type {
  BackdropId,
  CharacterId,
  CharacterPosition,
  ExploreHotspotOverride,
  ExplorePickupQuest,
  StageCharacter,
  StoryFlag,
  VnExploreStep,
} from "../vn/types";
import { WalkField } from "./kit/paper-motion.js";

export type PropSpec =
  | { kind: "wall"; w: number; h: number; windows: boolean; color: string }
  | { kind: "board"; headline: string; subline: string; w: number; h: number; accent: string }
  | { kind: "desk"; w: number; d: number; h: number; withMonitor: boolean }
  | { kind: "rack"; w?: number; d?: number; h?: number }
  | { kind: "cabinet"; h?: number; color?: string }
  | { kind: "plant"; scale: number }
  | { kind: "lamp"; h?: number };

export interface PropPlacement {
  spec: PropSpec;
  x: number;
  z: number;
  seed: number;
  yaw: number;
  delay: number;
  swayAmp: number;
}

export interface BoundsXZ {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const CHARACTER_STAGE_SLOTS: Record<
  CharacterPosition,
  { targetX: number; baseYaw: number }
> = {
  left: { targetX: -5.4, baseYaw: 0.2 },
  center: { targetX: 0, baseYaw: 0 },
  right: { targetX: 5.4, baseYaw: -0.2 },
};

export const CHARACTER_STAGE_Z = {
  speaking: -0.7,
  listening: -1.6,
} as const;

const ROOM_ACCENTS = {
  tealDeep: "#365861",
  teal: "#4b767b",
  terracotta: "#b7553b",
  ochre: "#d39c44",
  plum: "#6d5678",
  slate: "#596a7a",
} as const;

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

export const ROOM_LAYOUTS: Record<BackdropId, PropPlacement[]> = {
  lobby: [
    put(wall(10.6, 7.6, true, "#d4cbb8"), -8.4, -11.4, 101, 0.09, 0.05),
    put(wall(10.6, 7.6, true, "#d4cbb8"), 8.4, -11.4, 102, -0.09, 0.09),
    put(
      board("HEAVIG CORP", "PROJECT PROVIDENCE", 8.0, 4.7, ROOM_ACCENTS.tealDeep),
      0,
      -9.6,
      103,
      0,
      0.12,
    ),
    put(desk(5.8, 2.4, 2.2, false), 0, -6.2, 104, 0, 0.18),
    put(plant(1.1), -8.4, -6.2, 105, 0.78, 0.22, 0.025),
    put(plant(1.05), 8.4, -6.2, 106, -0.78, 0.25, 0.025),
    put(lamp(), -11.6, -4.0, 107, 0, 0.28, 0.01),
    put(lamp(), 11.6, -4.0, 108, 0, 0.3, 0.01),
  ],
  "sub-basement": [
    put(wall(10.4, 7.2, false, "#cdc6b4"), -8.4, -11.4, 201, 0.08, 0.04),
    put(wall(10.4, 7.2, false, "#cdc6b4"), 8.4, -11.4, 202, -0.08, 0.07),
    put(
      board("SUB-BASEMENT B", "00 DAYS SINCE FORCE PUSH", 8.2, 4.5, ROOM_ACCENTS.terracotta),
      0,
      -9.6,
      203,
      0,
      0.11,
    ),
    put(rack(6.2, 2.6, 2.0), -10.6, -6.6, 204, 0.2, 0.15),
    put(desk(4.6, 2.2, 2.1), -5.0, -6.2, 206, 0.08, 0.21),
    put(cabinet(3.8), 4.8, -6.2, 207, -0.1, 0.24),
    put(cabinet(3.8, ROOM_ACCENTS.teal), 7.6, -6.2, 208, -0.14, 0.27),
    put(rack(6.2, 2.6, 2.0), 10.6, -6.6, 205, -0.2, 0.18),
    put(plant(0.95), -12.0, -2.8, 209, 0.78, 0.3, 0.024),
    put(lamp(), 12.0, -3.2, 210, -0.45, 0.32, 0.01),
  ],
  boardroom: [
    put(wall(10.6, 7.6, true, "#d6cab5"), -8.4, -11.4, 301, 0.08, 0.05),
    put(wall(10.6, 7.6, true, "#d6cab5"), 8.4, -11.4, 302, -0.08, 0.08),
    put(
      board("FLOOR 42 SYNERGY", "Q4 HYPE +4200%", 7.8, 4.5, ROOM_ACCENTS.ochre),
      0,
      -9.6,
      303,
      0,
      0.12,
    ),
    put(desk(7.8, 2.8, 2.0, false), 0, -6.0, 304, 0, 0.18),
    put(plant(1.15), -9.6, -6.2, 305, 0.78, 0.22, 0.022),
    put(plant(1.1), 9.6, -6.2, 306, -0.78, 0.25, 0.022),
  ],
  "server-vault": [
    ...Array.from({ length: 6 }, (_, i) => {
      const x = -11.5 + i * 4.6;
      const z = i === 2 || i === 3 ? -9.6 : -7.2;
      return put(
        rack(i % 2 === 0 ? 6.6 : 5.8, 2.6, 2.0),
        x,
        z,
        401 + i,
        x < 0 ? 0.18 : -0.18,
        0.05 + i * 0.04,
      );
    }),
    put(desk(4.2, 2.0, 2.0), 0, -5.8, 410, 0, 0.28),
    put(lamp(), -11.6, -3.6, 411, 0, 0.32),
    put(lamp(), 11.6, -3.6, 412, 0, 0.34),
  ],
  "keynote-stage": [
    put(
      board("PROVIDENCE 365", "LIVE INVESTOR KEYNOTE", 10.8, 6.0, ROOM_ACCENTS.tealDeep),
      0,
      -9.8,
      501,
      0,
      0.08,
    ),
    put(desk(3.2, 2.0, 2.5, true), -4.6, -6.0, 502, 0.14, 0.18),
    put(lamp(6.2), -9.8, -6.4, 503, 0, 0.22),
    put(lamp(6.2), 9.8, -6.4, 504, 0, 0.24),
    put(plant(1.05), 11.2, -2.8, 505, -0.78, 0.28, 0.02),
  ],
  "airport-feed": [
    put(
      board("GATE B14 BOARDING", "FLIGHT NV-404 TO DESERT", 9.0, 4.8, ROOM_ACCENTS.plum),
      0,
      -9.6,
      601,
      0,
      0.08,
    ),
    put(cabinet(3.2, ROOM_ACCENTS.slate), -7.8, -6.4, 602, 0.18, 0.16),
    put(cabinet(2.8, ROOM_ACCENTS.terracotta), 7.8, -6.4, 603, -0.18, 0.2),
    put(lamp(), -10.8, -3.8, 604, 0, 0.24),
    put(lamp(), 10.8, -3.8, 605, 0, 0.26),
  ],
  "rooftop-rain": [
    put(rack(3.4, 4.0, 2.6), -8.8, -7.2, 701, 0.2, 0.08),
    put(rack(4.2, 3.8, 2.6), 8.8, -7.2, 702, -0.2, 0.14),
    put(lamp(6.0), -4.4, -9.2, 703, 0, 0.18),
    put(lamp(6.0), 4.4, -9.2, 704, 0, 0.22),
    put(plant(1.0), -11.6, -2.8, 705, 0.78, 0.26, 0.04),
  ],
  "senate-chamber": [
    put(wall(10.6, 7.6, false, "#c9baa6"), -8.4, -11.4, 801, 0.08, 0.05),
    put(wall(10.6, 7.6, false, "#c9baa6"), 8.4, -11.4, 802, -0.08, 0.08),
    put(
      board("SENATE OVERSIGHT", "TRANSPARENCY DECREE 23:54", 8.8, 4.8, "#7a3b42"),
      0,
      -9.6,
      803,
      0,
      0.12,
    ),
    put(desk(7.2, 2.4, 2.5, false), 0, -6.0, 804, 0, 0.18),
    put(lamp(), -10.2, -5.8, 805, 0, 0.24),
    put(lamp(), 10.2, -5.8, 806, 0, 0.26),
  ],
};

function propHalfExtents(spec: PropSpec): { hw: number; hd: number } {
  switch (spec.kind) {
    case "wall":
      return { hw: spec.w * 0.5, hd: 0.2 };
    case "board":
      return { hw: spec.w * 0.5, hd: 0.2 };
    case "desk":
      return { hw: spec.w * 0.5, hd: spec.d * 0.5 };
    case "rack":
      return { hw: (spec.w ?? 2.8) * 0.5, hd: (spec.d ?? 2.2) * 0.5 };
    case "cabinet":
      return { hw: 1.1, hd: 1.0 };
    case "plant":
      return { hw: 1.35 * spec.scale, hd: 1.35 * spec.scale };
    case "lamp":
      return { hw: 0.9, hd: 0.9 };
  }
}

export function getPropBounds(p: PropPlacement): BoundsXZ {
  const { hw, hd } = propHalfExtents(p.spec);
  const c = Math.abs(Math.cos(p.yaw));
  const s = Math.abs(Math.sin(p.yaw));
  const rx = hw * c + hd * s;
  const rz = hw * s + hd * c;
  return { minX: p.x - rx, maxX: p.x + rx, minZ: p.z - rz, maxZ: p.z + rz };
}

export function boundsOverlap(a: BoundsXZ, b: BoundsXZ, margin = 0): boolean {
  return (
    a.minX < b.maxX + margin &&
    a.maxX + margin > b.minX &&
    a.minZ < b.maxZ + margin &&
    a.maxZ + margin > b.minZ
  );
}

export type HotspotMarkerStyle = "objective" | "clue" | "locked" | "collected";

export type HotspotAction =
  | { kind: "deliver" }
  | { kind: "locked"; speaker: string; text: string }
  | {
      kind: "pickup";
      isBonus: boolean;
      itemName: string;
      speaker: string;
      role?: string;
      text: string;
      setsFlag?: StoryFlag;
    }
  | { kind: "inspect"; speaker: string; role?: string; text: string; setsFlag?: StoryFlag };

export interface RoomHotspot {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  markerStyle: HotspotMarkerStyle;
  action: HotspotAction;
}

export const ROOM_WALK_BOUNDS = {
  minX: -10.4,
  maxX: 10.4,
  minZ: -5.1,
  maxZ: 4.5,
} as const;

export const ROOM_SPAWN = { x: 0, z: 2.8 } as const;

const PLAYER_FOOT_RADIUS = 0.55;
const PROP_COLLISION_PAD = 0.22;
const NPC_COLLISION_RADIUS = 1.1;

function terminalSpot(id: string, label: string, x: number, z: number): RoomHotspot {
  return {
    id,
    label,
    x,
    z,
    radius: 2.45,
    markerStyle: "objective",
    action: { kind: "deliver" },
  };
}

function inspectSpot(
  id: string,
  label: string,
  x: number,
  z: number,
  speaker: string,
  text: string,
  role?: string,
): RoomHotspot {
  return {
    id,
    label,
    x,
    z,
    radius: 2.25,
    markerStyle: "clue",
    action: { kind: "inspect", speaker, text, ...(role ? { role } : {}) },
  };
}

export const ROOM_HOTSPOTS: Record<BackdropId, RoomHotspot[]> = {
  lobby: [
    terminalSpot("workstation", "Reception Terminal", 0, -3.5),
    inspectSpot(
      "atrium-plaque",
      "Atrium Plaque",
      -5.4,
      -3.8,
      "Wall Plaque",
      "PROJECT PROVIDENCE: Defining Mankind by Q4. Someone penciled underneath: 'Q4 of which century?'",
      "One Heavig Way",
    ),
    inspectSpot(
      "lobby-plant",
      "Atrium Ficus",
      7.2,
      -3.5,
      "Intern (You)",
      "The ficus is plastic, yet it still outranks infrastructure engineering on the org chart.",
    ),
  ],
  "sub-basement": [
    terminalSpot("workstation", "CRT Workstation", -3.4, -3.7),
    inspectSpot(
      "force-push-board",
      "Incident Counter",
      0,
      -3.9,
      "Notice Board",
      "00 DAYS SINCE FORCE PUSH. Both zeroes are laminated and bolted straight into the drywall.",
      "Sub-Basement B",
    ),
    inspectSpot(
      "filing-cabinets",
      "Filing Cabinets",
      6.2,
      -3.7,
      "Drawer Label",
      "Top drawer: 'Legacy Hotfixes (Do Not Rebase)'. Bottom drawer: emergency espresso grounds that smell like laser toner.",
      "Archive",
    ),
    inspectSpot(
      "buzzing-rack",
      "Server Rack 04",
      -8.4,
      -3.5,
      "Sticky Note",
      "If the amber LED blinks twice, do not make eye contact with PROVIDENCE-GATE and never push directly to main.",
      "Maren's Handwriting",
    ),
  ],
  boardroom: [
    terminalSpot("workstation", "Boardroom Console", 0, -3.4),
    inspectSpot(
      "hype-chart",
      "Q4 Hype Board",
      -6.2,
      -3.6,
      "Chart Legend",
      "The vertical axis starts at +4,000% and has no units. A gold laser pointer is taped to the corner for 'vision alignment'.",
      "Floor 42",
    ),
    inspectSpot(
      "exec-plant",
      "Executive Plant",
      7.2,
      -3.5,
      "Crumpled Memo",
      "Tucked behind the terracotta pot: 'Remind interns that Sovereign Tier has zero known compliance risks.'",
      "Board Draft",
    ),
  ],
  "server-vault": [
    terminalSpot("workstation", "Vault Crash Cart", 0, -3.5),
    inspectSpot(
      "cold-aisle",
      "Cold Aisle Rack",
      -6.8,
      -3.6,
      "Maintenance Tag",
      "Cooling fans roar at 78 dB. Someone taped a laminated Git reflog cheat sheet inside the glass door.",
      "Cold Vault 07",
    ),
    inspectSpot(
      "tape-archive",
      "Reflog Vault",
      6.8,
      -3.6,
      "Tape Label",
      "WARNING: Do not run git gc --prune=now until Legal signs off on the 2024 mystery commits.",
      "Cold Storage",
    ),
  ],
  "keynote-stage": [
    terminalSpot("workstation", "Stage Lectern", -4.6, -3.5),
    inspectSpot(
      "teleprompter",
      "Keynote Backdrop",
      0.8,
      -3.9,
      "Teleprompter",
      "Three hundred investor badges glint in the rows below. Line 14 reads simply: '[PAUSE FOR SYNERGY APPLAUSE]'.",
      "Auditorium Alpha",
    ),
    inspectSpot(
      "stage-rig",
      "Sentiment Monitor",
      7.4,
      -3.5,
      "Stage Crew Note",
      "Live buzzword density is at 99.4%. One broken demo build on stage would vaporize half the slide deck.",
      "Backstage",
    ),
  ],
  "airport-feed": [
    terminalSpot("workstation", "Gate B14 Laptop", 0, -3.8),
    inspectSpot(
      "carryon-locker",
      "Carry-On Locker",
      -6.6,
      -3.6,
      "Gate Display",
      "Flight NV-404 to Desert boards in 18 minutes. The public Wi-Fi is named 'NotHeavigProd' with two shaky bars.",
      "Terminal B",
    ),
    inspectSpot(
      "boarding-kiosk",
      "Boarding Kiosk",
      6.6,
      -3.6,
      "Kiosk Screen",
      "Prints boarding passes, baggage tags, and if you hold Shift, emergency SSH deploy keys.",
      "Gate B14",
    ),
  ],
  "rooftop-rain": [
    terminalSpot("workstation", "Field Terminal", 0, -3.8),
    inspectSpot(
      "hvac-west",
      "West HVAC Unit",
      -6.6,
      -3.6,
      "Intern (You)",
      "Rain drums against the folded cardstock vents. Somewhere forty floors below, the build server is still humming.",
      "23:19",
    ),
    inspectSpot(
      "hvac-east",
      "East Relay Box",
      6.6,
      -3.6,
      "Brass Tag",
      "Engraved by Maren's predecessor: 'Trust the commit graph, not the slide deck.'",
      "Roof Access",
    ),
  ],
  "senate-chamber": [
    terminalSpot("workstation", "Evidence Terminal", 0, -3.5),
    inspectSpot(
      "subpoena-desk",
      "Subpoena Docket",
      -6.2,
      -3.6,
      "Docket 23:54",
      "Stamped in red ink: every commit hash and author trail enters the congressional record at midnight.",
      "Oversight Room 216",
    ),
    inspectSpot(
      "press-bench",
      "Press Bench",
      6.4,
      -3.6,
      "Reporter Notes",
      "Two dozen laptops are tuned to the live repository audit. One clean history rewrite changes the headline.",
      "Capitol Press",
    ),
  ],
};

const NPC_CHAT_LINES: Record<CharacterId, { name: string; role: string; text: string }> = {
  maren: {
    name: "Maren Vance",
    role: "Staff Infrastructure Engineer",
    text: "Take a breath, read the diff before you commit, and walk over to the glowing workstation whenever you are ready.",
  },
  trevor: {
    name: "Trevor Vance",
    role: "VP of Vision & Synergy",
    text: "Love the proactive footwork, Intern. Now sprint to that terminal and ship something the board can screenshot.",
  },
  gavin: {
    name: "Gavin Brooks",
    role: "Principal Growth Hacker",
    text: "Don't mind the amber LEDs, that's just velocity. Hop on the workstation before Q4 closes.",
  },
  gate: {
    name: "PROVIDENCE-GATE",
    role: "Corporate Compliance CI",
    text: "PEDESTRIAN TELEMETRY LOGGED. PROCEED TO DESIGNATED TERMINAL STATION TO RESUME APPROVED PRODUCTIVITY.",
  },
  senator: {
    name: "Senator Vance",
    role: "Chair, AI Oversight Committee",
    text: "The committee is waiting on the repository record. Step up to the evidence terminal when you are prepared.",
  },
};

export function getRoomHotspots(backdrop: BackdropId, stage: StageCharacter[]): RoomHotspot[] {
  const npcSpots: RoomHotspot[] = stage.map((ch) => {
    const slot = CHARACTER_STAGE_SLOTS[ch.position];
    const info = NPC_CHAT_LINES[ch.id];
    return inspectSpot(
      `npc-${ch.id}`,
      `Talk to ${info.name.split(" ")[0]}`,
      slot.targetX,
      CHARACTER_STAGE_Z.listening + 2.05,
      info.name,
      info.text,
      info.role,
    );
  });
  return [...ROOM_HOTSPOTS[backdrop], ...npcSpots];
}

function pickupHotspot(
  base: RoomHotspot,
  quest: ExplorePickupQuest,
  isBonus: boolean,
  collected: boolean,
): RoomHotspot {
  if (collected) {
    return {
      ...base,
      markerStyle: "collected",
      action: {
        kind: "inspect",
        speaker: quest.speaker,
        text: `Already collected: ${quest.itemName}.`,
        ...(quest.role ? { role: quest.role } : {}),
      },
    };
  }
  return {
    ...base,
    markerStyle: "clue",
    action: {
      kind: "pickup",
      isBonus,
      itemName: quest.itemName,
      speaker: quest.speaker,
      text: quest.pickupText,
      ...(quest.role ? { role: quest.role } : {}),
      ...(quest.setsFlag ? { setsFlag: quest.setsFlag } : {}),
    },
  };
}

function applyClueOverride(spot: RoomHotspot, over: ExploreHotspotOverride): RoomHotspot {
  return {
    ...spot,
    action: {
      kind: "inspect",
      speaker: over.speaker,
      text: over.text,
      ...(over.role ? { role: over.role } : {}),
      ...(over.setsFlag ? { setsFlag: over.setsFlag } : {}),
    },
  };
}

function mapQuestSpot(
  spot: RoomHotspot,
  step: VnExploreStep,
  collectedIds: ReadonlySet<string>,
  overrideMap: ReadonlyMap<string, ExploreHotspotOverride>,
): RoomHotspot {
  const deliverId = step.deliverHotspotId ?? "workstation";
  if (spot.id === deliverId) {
    return collectedIds.has(step.pickup.hotspotId)
      ? { ...spot, markerStyle: "objective", action: { kind: "deliver" } }
      : {
          ...spot,
          markerStyle: "locked",
          action: { kind: "locked", speaker: spot.label, text: step.lockedText },
        };
  }
  if (spot.id === step.pickup.hotspotId) {
    return pickupHotspot(spot, step.pickup, false, collectedIds.has(spot.id));
  }
  if (step.bonusPickup && spot.id === step.bonusPickup.hotspotId) {
    return pickupHotspot(spot, step.bonusPickup, true, collectedIds.has(spot.id));
  }
  const over = overrideMap.get(spot.id);
  return over ? applyClueOverride(spot, over) : spot;
}

export function getQuestHotspots(
  backdrop: BackdropId,
  stage: StageCharacter[],
  step: VnExploreStep,
  collectedIds: ReadonlySet<string>,
): RoomHotspot[] {
  const baseSpots = getRoomHotspots(backdrop, stage);
  const overrideMap = new Map((step.clueOverrides ?? []).map((o) => [o.hotspotId, o]));
  return baseSpots.map((spot) => mapQuestSpot(spot, step, collectedIds, overrideMap));
}

export function createRoomWalkField(backdrop: BackdropId, stage: StageCharacter[]): WalkField {
  const field = new WalkField({ step: 0.75, radius: PLAYER_FOOT_RADIUS });
  field.block(
    (x, z) =>
      x < ROOM_WALK_BOUNDS.minX ||
      x > ROOM_WALK_BOUNDS.maxX ||
      z < ROOM_WALK_BOUNDS.minZ ||
      z > ROOM_WALK_BOUNDS.maxZ,
  );
  const propBoxes = ROOM_LAYOUTS[backdrop].map(getPropBounds);
  field.block((x, z) =>
    propBoxes.some(
      (b) =>
        x >= b.minX - PROP_COLLISION_PAD &&
        x <= b.maxX + PROP_COLLISION_PAD &&
        z >= b.minZ - PROP_COLLISION_PAD &&
        z <= b.maxZ + PROP_COLLISION_PAD,
    ),
  );
  for (const ch of stage) {
    const slot = CHARACTER_STAGE_SLOTS[ch.position];
    field.solid(slot.targetX, CHARACTER_STAGE_Z.listening, NPC_COLLISION_RADIUS);
  }
  return field;
}
