// BioHuman domain types for agent-plan-v1 & ActionRegistry integration
export type AgentExerciseType =
  | 'weight_reps'
  | 'bodyweight_reps'
  | 'assisted_bodyweight'
  | 'duration'
  | 'distance_duration';

export type AgentMuscleGroup =
  | 'back'
  | 'chest'
  | 'shoulders'
  | 'arms'
  | 'core'
  | 'legs'
  | 'glutes'
  | 'neck'
  | 'forearms'
  | 'full_body'
  | 'cardio';

export type AgentRoutineKind =
  | 'strength'
  | 'hypertrophy'
  | 'calisthenics'
  | 'mobility'
  | 'cardio'
  | 'mixed';

export type AgentItemMode = 'reps' | 'time' | 'cardio';

export type AgentProgression = 'none' | 'linear' | 'double' | 'greyskull' | 'time';

export type AgentGoal = 'strength' | 'hypertrophy' | 'endurance' | 'mobility' | 'skill';

export interface AgentCustomExercise {
  slug: string;
  name: string;
  name_es: string;
  muscleGroup: AgentMuscleGroup;
  equipment: string;
  exerciseType: AgentExerciseType;
  instructions?: string;
}

export interface AgentRoutineItem {
  ref: `wg:${string}` | `custom:${string}`;
  mode: AgentItemMode;
  sets: number;
  repsMin?: number;
  reps: number;
  weightKg: number;
  durationS: number;
  distanceM: number;
  restS: number;
  prog: AgentProgression;
  goal: AgentGoal;
  notes?: string;
}

export interface AgentRoutineV2 {
  v: 2;
  id: string;
  name: string;
  kind: AgentRoutineKind;
  updatedAt: string;
  items: AgentRoutineItem[];
}

export interface AgentProgramDay {
  week: number;
  day: number;
  routineId: string;
}

export interface AgentProgramDeload {
  everyNWeeks: number;
  factor: number;
  reactive: boolean;
}

export interface AgentProgram {
  id: string;
  name: string;
  goal: AgentGoal;
  startDate: string;
  weeks: number;
  daysPerWeek: number;
  days: AgentProgramDay[];
  deload?: AgentProgramDeload;
  source: 'user';
}

export interface AgentPlanV1 {
  schema: 'biohuman/agent-plan-v1';
  generatedAt: string;
  generatedBy: string;
  summary: string;
  safetyNotes?: string[];
  customExercises?: AgentCustomExercise[];
  routines: AgentRoutineV2[];
  program?: AgentProgram;
}

export interface CatalogueEntryRef {
  id: string;
  slug: string;
  name: string;
  name_es?: string;
  muscleGroup?: string;
  equipment?: string;
  exerciseType?: string;
}

export interface SafeTrainingProfile {
  goal?: string;
  level?: string;
  daysPerWeek?: number;
  sessionMinutes?: number;
  equipment?: string[];
  units?: 'kg' | 'lb';
}

export interface SessionSummaryPoint {
  date: string;
  routineId?: string;
  routineName?: string;
  durationMin: number;
  totalSets: number;
  totalVolumeKg: number;
}

export interface BiohumanDomainPort {
  getTrainingProfile(): Promise<SafeTrainingProfile>;
  searchCatalogue(query?: string, muscle?: string, equipment?: string): CatalogueEntryRef[];
  hasCatalogueRef(ref: string): boolean;
  listCustomExercises(): Promise<AgentCustomExercise[]>;
  upsertCustomExercise(ex: AgentCustomExercise): Promise<void>;
  deleteCustomExercise(slug: string): Promise<void>;
  listRoutines(): Promise<AgentRoutineV2[]>;
  getRoutine(id: string): Promise<AgentRoutineV2 | undefined>;
  upsertRoutine(routine: AgentRoutineV2): Promise<void>;
  deleteRoutine(id: string): Promise<void>;
  getActiveProgram(): Promise<AgentProgram | undefined>;
  saveProgram(program: AgentProgram): Promise<void>;
  deleteProgram(id: string): Promise<void>;
  getHistorySummary(days?: number): Promise<{
    periodDays: number;
    totalSessions: number;
    totalSets: number;
    totalVolumeKg: number;
    recent: SessionSummaryPoint[];
  }>;
}
