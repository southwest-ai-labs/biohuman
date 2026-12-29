/** Persistence for the optional training profile, its weekly program and off-catalogue skills. */
import type { Program } from '../model/types';
import { validateSkillMeasure, type SkillMeasure } from '../domain/skill-measures';
import { validateTrainingProfile, type TrainingProfile } from '../domain/training-plan';
import { validateProgram } from './validate';
import { del, getMeta, list, put, setMeta } from './repo';

export const PROFILE_KEY = 'training-profile';
export const SKILL_MEASURES_KEY = 'skill-measures';

/** Returns null when the user has not answered onboarding yet. A corrupt value is an error, not a silent default. */
export async function loadTrainingProfile(): Promise<TrainingProfile | null> {
  const stored = await getMeta<unknown>(PROFILE_KEY);
  if (stored === undefined || stored === null) return null;
  return validateTrainingProfile(stored);
}

export async function saveTrainingProfile(profile: TrainingProfile): Promise<TrainingProfile> {
  const valid = validateTrainingProfile(profile);
  await setMeta(PROFILE_KEY, valid);
  return valid;
}

export async function forgetTrainingProfile(): Promise<void> {
  await setMeta(PROFILE_KEY, null);
}

/** Newest start date first; the app shows the first row as the active plan. */
export async function listPrograms(): Promise<Program[]> {
  const rows = await list('programs');
  return rows.sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export async function saveProgram(program: Program): Promise<Program> {
  validateProgram(program);
  await put('programs', program);
  return program;
}

export async function removeProgram(id: string): Promise<void> {
  await del('programs', id);
}

export async function loadSkillMeasures(): Promise<SkillMeasure[]> {
  const stored = await getMeta<unknown>(SKILL_MEASURES_KEY);
  if (!Array.isArray(stored)) return [];
  return stored.map(validateSkillMeasure).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export async function saveSkillMeasures(measures: readonly SkillMeasure[]): Promise<void> {
  const valid = measures.map(validateSkillMeasure);
  await setMeta(SKILL_MEASURES_KEY, valid);
}
