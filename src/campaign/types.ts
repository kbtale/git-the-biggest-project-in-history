import type { RepoState } from "../engine/types";

export type ActNumber = 1 | 2 | 3 | 4;

export type SpeakerId = "maren" | "trevor" | "gavin" | "gate";

export interface CommsMessage {
  speaker: SpeakerId;
  name: string;
  role: string;
  timestamp: string;
  text: string;
}

export interface ObjectiveStatus {
  id: string;
  label: string;
  passed: boolean;
}

export interface MissionValidation {
  complete: boolean;
  objectives: ObjectiveStatus[];
}

export interface HintLadder {
  nudge: string;
  concept: string;
  commandExample: string;
}

export interface MissionDefinition {
  id: string;
  chapterNumber: number;
  act: ActNumber;
  actTitle: string;
  title: string;
  subtitle: string;
  par: number;
  featuredCommands: string[];
  featuredFlags: string[];
  comms: CommsMessage[];
  debrief: string;
  hints: HintLadder;
  setup: () => RepoState;
  validate: (state: RepoState, history: string[]) => MissionValidation;
}

export interface SandboxPreset {
  id: string;
  name: string;
  description: string;
  setup: () => RepoState;
}

export interface ParRating {
  stars: 1 | 2 | 3;
  rank: "Merged" | "Staff Engineer" | "Git Wizard";
}
