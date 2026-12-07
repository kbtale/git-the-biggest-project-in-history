import type { RepoState } from "../engine/types";

export type ActNumber = 1 | 2 | 3 | 4;

export interface MissionDefinition {
  id: string;
  chapterNumber: number;
  act: ActNumber;
  title: string;
  par: number;
  featuredCommands: string[];
  setup: () => RepoState;
  validate: (state: RepoState, history: string[]) => boolean;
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
