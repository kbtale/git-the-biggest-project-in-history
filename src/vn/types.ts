export type BackdropId =
  | "lobby"
  | "sub-basement"
  | "boardroom"
  | "server-vault"
  | "keynote-stage"
  | "airport-feed"
  | "rooftop-rain"
  | "senate-chamber";

export type MoodId = "normal" | "amber-alert" | "red-alert" | "keynote-glare" | "noir";

export type CharacterId = "maren" | "trevor" | "gavin" | "gate" | "senator";

export type SpeakerId = CharacterId | "intern" | "narrator";

export type CharacterPosition = "left" | "center" | "right";

export type CharacterPose = "calm" | "annoyed" | "smug" | "panicked" | "ominous" | "glitched";

export interface StageCharacter {
  id: CharacterId;
  position: CharacterPosition;
  pose: CharacterPose;
  speaking?: boolean;
}

export interface StagePose {
  backdrop?: BackdropId;
  mood?: MoodId;
  stage?: StageCharacter[];
}

export interface PlayerStats {
  sanity: number;
  cynicism: number;
  corporate: number;
}

export const STORY_FLAGS = [
  "flattered-trevor",
  "roasted-trevor",
  "challenged-gate",
  "bypassed-gate",
  "sided-with-board",
  "challenged-hype",
  "brokered-peace",
  "called-out-gavin",
  "negotiated-equity",
  "exposed-heavig",
  "found-sovereign-memo",
  "clean-merge-purist",
  "clean-revert-hero",
  "history-surgeon",
  "reflog-archaeologist",
  "route-corporate-fix",
  "route-vault-audit",
] as const;

export type StoryFlag = (typeof STORY_FLAGS)[number];

export type StoryCondition =
  | { kind: "flag"; flag: StoryFlag }
  | { kind: "not-flag"; flag: StoryFlag }
  | { kind: "stat-min"; stat: keyof PlayerStats; min: number };

export interface VnDialogueStep extends StagePose {
  kind: "dialogue";
  speaker: string;
  speakerId: SpeakerId;
  role?: string;
  text: string;
  sfx?: "alert";
  when?: StoryCondition;
  ripple?: string;
}

export interface VnChoiceOption {
  id: string;
  label: string;
  effects?: Partial<PlayerStats>;
  setsFlag?: StoryFlag;
  reply: VnDialogueStep[];
}

export interface VnChoiceStep extends StagePose {
  kind: "choice";
  prompt: string;
  options: VnChoiceOption[];
  when?: StoryCondition;
}

export interface ExplorePickupQuest {
  hotspotId: string;
  itemName: string;
  speaker: string;
  role?: string;
  pickupText: string;
  setsFlag?: StoryFlag;
}

export interface ExploreHotspotOverride {
  hotspotId: string;
  speaker: string;
  role?: string;
  text: string;
  setsFlag?: StoryFlag;
}

export interface VnExploreStep extends StagePose {
  kind: "explore";
  findObjective: string;
  deliverObjective: string;
  lockedText: string;
  pickup: ExplorePickupQuest;
  deliverHotspotId?: string;
  bonusPickup?: ExplorePickupQuest;
  clueOverrides?: ExploreHotspotOverride[];
  when?: StoryCondition;
}

export type VnStep = VnDialogueStep | VnChoiceStep | VnExploreStep;

export interface ChapterVnScript {
  missionId: string;
  initialBackdrop: BackdropId;
  initialMood: MoodId;
  initialStage: StageCharacter[];
  intro: VnStep[];
  terminal: StagePose;
  outro: VnStep[];
}

export interface EndingSummary {
  id: "whistleblower" | "vp-alignment" | "basement-ghost" | "clean-legend";
  title: string;
  subtitle: string;
  paragraphs: string[];
  recap: string[];
}
