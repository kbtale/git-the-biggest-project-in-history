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

export type CharacterPosition = "left" | "center" | "right";

export type CharacterPose = "calm" | "annoyed" | "smug" | "panicked" | "ominous" | "glitched";

export interface StageCharacter {
  id: CharacterId;
  position: CharacterPosition;
  pose: CharacterPose;
  speaking?: boolean;
}

export interface PlayerStats {
  sanity: number;
  cynicism: number;
  corporate: number;
}

export interface VnDialogueStep {
  kind: "dialogue";
  speaker: string;
  speakerId?: CharacterId | "intern" | "narrator";
  role?: string;
  text: string;
  backdrop?: BackdropId;
  mood?: MoodId;
  stage?: StageCharacter[];
  sfx?: "blip" | "alert" | "glitch" | "step";
}

export interface VnChoiceOption {
  id: string;
  label: string;
  effects?: Partial<PlayerStats>;
  reply: VnDialogueStep[];
}

export interface VnChoiceStep {
  kind: "choice";
  prompt: string;
  backdrop?: BackdropId;
  mood?: MoodId;
  stage?: StageCharacter[];
  options: VnChoiceOption[];
}

export interface VnTerminalStep {
  kind?: "terminal";
  title: string;
  investigationBrief: string;
  commandGuidance: string;
  backdrop?: BackdropId;
  mood?: MoodId;
  stage?: StageCharacter[];
}

export type VnStep = VnDialogueStep | VnChoiceStep | VnTerminalStep;

export interface ChapterVnScript {
  missionId: string;
  initialBackdrop: BackdropId;
  initialMood: MoodId;
  initialStage: StageCharacter[];
  intro: VnStep[];
  terminal: VnTerminalStep;
  outro: VnDialogueStep[];
}

export interface EndingSummary {
  id: "whistleblower" | "vp-alignment" | "basement-ghost";
  title: string;
  subtitle: string;
  paragraphs: string[];
}
