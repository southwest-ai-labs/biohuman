/**
 * Optional training profile and the weekly plan derived from it.
 *
 * Privacy boundary: this module only holds training preferences — goal, level, days per
 * week, session length and available equipment. It never asks for injuries, diagnoses,
 * age or sex, and nothing here leaves the device.
 *
 * The plan is a conservative, editable proposal. It rotates the user's own routines; it
 * does not prescribe loads, diagnose anything or replace professional review.
 */
import { exByRef } from '../model/catalogue';
import type { Program, RoutineV2 } from '../model/types';
import { isoOf, startOfWeek } from './dates';

export type Goal = 'strength' | 'skills' | 'consistency';
export type Level = 'beginner' | 'intermediate' | 'advanced';

export interface TrainingProfile {
  v: 1;
  goal: Goal;
  level: Level;
  daysPerWeek: number;
  sessionMin: number;
  equipment: string[];
  updatedAt: string;
}

export const GOALS: readonly { id: Goal; es: string; en: string }[] = [
  { id: 'strength', es: 'Fuerza', en: 'Strength' },
  { id: 'skills', es: 'Habilidades', en: 'Skills' },
  { id: 'consistency', es: 'Constancia', en: 'Consistency' }
];

export const LEVELS: readonly { id: Level; es: string; en: string }[] = [
  { id: 'beginner', es: 'Principiante', en: 'Beginner' },
  { id: 'intermediate', es: 'Intermedio', en: 'Intermediate' },
  { id: 'advanced', es: 'Avanzado', en: 'Advanced' }
];

/** Catalogue equipment labels the profile may declare. Bodyweight is always available. */
export const PROFILE_EQUIPMENT = [
  'Bodyweight', 'Pull-up Bar', 'Wall', 'Dumbbell', 'Kettlebell', 'Resistance Band',
  'Bench', 'Box', 'Chair', 'Towel', 'Plate', 'Doorway', 'Stability Ball', 'Barbell', 'Cable', 'Machine', 'Cardio'
] as const;

const PROFILE_KEYS = 'v goal level daysPerWeek sessionMin equipment updatedAt';
const isTime = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v));

/** Strict at the storage boundary: unknown fields are rejected, never silently kept. */
export function validateTrainingProfile(x: unknown): TrainingProfile {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw Error('Perfil de entrenamiento inválido');
  const p = x as Record<string, unknown>;
  if (!Object.keys(p).every((k) => PROFILE_KEYS.split(' ').includes(k))) throw Error('Perfil de entrenamiento inválido');
  if (p.v !== 1) throw Error('Perfil de entrenamiento inválido');
  if (!GOALS.some((g) => g.id === p.goal)) throw Error('Objetivo inválido: elige fuerza, habilidades o constancia');
  if (!LEVELS.some((l) => l.id === p.level)) throw Error('Nivel inválido: elige principiante, intermedio o avanzado');
  if (typeof p.daysPerWeek !== 'number' || !Number.isInteger(p.daysPerWeek) || p.daysPerWeek < 2 || p.daysPerWeek > 6) throw Error('Días por semana: 2–6');
  if (typeof p.sessionMin !== 'number' || !Number.isInteger(p.sessionMin) || p.sessionMin < 10 || p.sessionMin > 180) throw Error('Duración por sesión: 10–180 min');
  if (!Array.isArray(p.equipment) || p.equipment.length > PROFILE_EQUIPMENT.length) throw Error('Equipo inválido');
  if (!p.equipment.every((e) => typeof e === 'string' && (PROFILE_EQUIPMENT as readonly string[]).includes(e))) throw Error('Equipo inválido');
  if (!isTime(p.updatedAt)) throw Error('Perfil de entrenamiento inválido');
  return {
    v: 1, goal: p.goal as Goal, level: p.level as Level, daysPerWeek: p.daysPerWeek,
    sessionMin: p.sessionMin, equipment: [...new Set(p.equipment as string[])], updatedAt: p.updatedAt
  };
}

const SKILL_REF = /handstand|planche|lever|l-sit|muscle-up|pistol|front-lever|back-lever/;

/**
 * Deterministic ordering score for a routine. Unavailable equipment penalises heavily, so a
 * profile without a pull-up bar does not get a pull-up routine first.
 */
export function routineScore(routine: RoutineV2, profile: Pick<TrainingProfile, 'goal' | 'equipment'>): number {
  const available = new Set(['Bodyweight', ...profile.equipment]);
  let score = 0;
  for (const item of routine.items) {
    const ex = exByRef(item.ref);
    const equipment = ex?.equipment ?? 'Bodyweight';
    if (!available.has(equipment)) score -= 4;
    const mode = item.mode ?? (ex?.exerciseType === 'duration' ? 'time' : ex?.exerciseType === 'distance_duration' ? 'cardio' : 'reps');
    if (profile.goal === 'skills' && (mode === 'time' || SKILL_REF.test(item.ref))) score += 3;
    else if (profile.goal === 'strength' && mode === 'reps') score += 2;
    else if (profile.goal === 'consistency') score -= routine.items.length * 0.1;
  }
  return score;
}

const orderedRoutines = (profile: TrainingProfile, routines: readonly RoutineV2[]): RoutineV2[] =>
  [...routines].sort((a, b) => routineScore(b, profile) - routineScore(a, profile) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

export interface BuildOptions { startDate?: string; weeks?: number }

/**
 * Rotates the user's routines over `weeks` × `daysPerWeek`, starting on the Monday of
 * `startDate`'s week. The same routine may repeat when there are fewer routines than days.
 */
export function buildProgram(profile: TrainingProfile, routines: readonly RoutineV2[], opts: BuildOptions = {}): Program {
  const usable = routines.filter((r) => r.items.length > 0);
  if (!usable.length) throw Error('Crea o adopta al menos una rutina antes de generar el programa.');
  const startDate = opts.startDate ?? isoOf(new Date());
  if (!/^\d{4}-\d\d-\d\d$/.test(startDate) || !Number.isFinite(Date.parse(startDate))) throw Error('Fecha de inicio inválida');
  const weeks = opts.weeks ?? 4;
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 26) throw Error('Duración del programa: 1–26 semanas');
  const ordered = orderedRoutines(profile, usable);
  const days: Program['days'] = [];
  for (let week = 1; week <= weeks; week++)
    for (let day = 1; day <= profile.daysPerWeek; day++)
      days.push({ week, day, routineId: ordered[((week - 1) * profile.daysPerWeek + day - 1) % ordered.length].id });
  return {
    id: `program-${startDate}`, name: 'Programa semanal', goal: profile.goal, startDate, weeks,
    daysPerWeek: profile.daysPerWeek, days, deload: { everyNWeeks: 4, factor: 0.7, reactive: true }, source: 'assessment'
  };
}

/** ISO date of a planned day; weeks start on Monday, like `weekKey` in the history views. */
export function planDayDate(startDate: string, week: number, day: number): string {
  const base = startOfWeek(startDate);
  base.setDate(base.getDate() + (week - 1) * 7 + (day - 1));
  return isoOf(base);
}

/** Local calendar date (YYYY-MM-DD) of an instant in the user's time zone. */
export function localDate(at: string, timeZone = 'America/Bogota'): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(at));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export interface PlanDayState { week: number; day: number; date: string; routineId: string; done: boolean }
export interface Adherence {
  planned: number; completed: number; pct: number; next: PlanDayState | null;
  byWeek: { week: number; planned: number; completed: number }[]; days: PlanDayState[];
}

/**
 * Adherence against the plan as it stands today. A planned day counts as done when a saved
 * session of that routine starts on that local date; future days are never counted as missed.
 */
export function planAdherence(
  program: Program, sessions: readonly { startedAt: string; routineId?: string }[],
  opts: { timeZone?: string; today?: string } = {}
): Adherence {
  const timeZone = opts.timeZone ?? 'America/Bogota';
  const today = opts.today ?? localDate(new Date().toISOString(), timeZone);
  const done = new Set(sessions.map((s) => `${localDate(s.startedAt, timeZone)}|${s.routineId ?? ''}`));
  const days: PlanDayState[] = program.days
    .map((d) => {
      const date = planDayDate(program.startDate, d.week, d.day);
      return { week: d.week, day: d.day, date, routineId: d.routineId, done: done.has(`${date}|${d.routineId}`) };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.day - b.day);
  const past = days.filter((d) => d.date <= today);
  const completed = past.filter((d) => d.done).length;
  const weeks = [...new Set(days.map((d) => d.week))].map((week) => {
    const rows = days.filter((d) => d.week === week && d.date <= today);
    return { week, planned: rows.length, completed: rows.filter((d) => d.done).length };
  });
  return {
    planned: past.length, completed, pct: past.length ? Math.round((completed / past.length) * 100) : 0,
    next: days.find((d) => d.date >= today && !d.done) ?? null, byWeek: weeks, days
  };
}

/** Edits one planned day. Keeps the plan id and dates; the plan becomes user-owned. */
export function setPlanDay(program: Program, week: number, day: number, routineId: string): Program {
  if (!routineId) throw Error('Rutina inválida');
  const target = program.days.find((d) => d.week === week && d.day === day);
  if (!target) throw Error('Día no encontrado en el programa');
  return { ...program, source: 'user', days: program.days.map((d) => (d === target ? { ...d, routineId } : { ...d })) };
}
