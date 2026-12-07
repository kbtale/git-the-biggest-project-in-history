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

export interface VnDialogueStep extends StagePose {
  kind: "dialogue";
  speaker: string;
  speakerId: SpeakerId;
  role?: string;
  text: string;
  sfx?: "alert";
}

export interface VnChoiceOption {
  id: string;
  label: string;
  effects?: Partial<PlayerStats>;
  reply: VnDialogueStep[];
}

export interface VnChoiceStep extends StagePose {
  kind: "choice";
  prompt: string;
  options: VnChoiceOption[];
}

export type VnStep = VnDialogueStep | VnChoiceStep;

export interface ChapterVnScript {
  missionId: string;
  initialBackdrop: BackdropId;
  initialMood: MoodId;
  initialStage: StageCharacter[];
  intro: VnStep[];
  terminal: StagePose;
  outro: VnDialogueStep[];
}

export interface EndingSummary {
  id: "whistleblower" | "vp-alignment" | "basement-ghost";
  title: string;
  subtitle: string;
  paragraphs: string[];
}
