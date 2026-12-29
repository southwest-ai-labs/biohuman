/** v1 -> v2 lift. Pure, idempotent (v2 input is returned as-is), unknown refs kept and flagged. */
import type { ActiveSession, Preferences, Routine, SetLog, Workout } from '../training';
import { exByRef, modeOf } from './catalogue';
import type { ActiveSessionV2, BodyMetric, Block, LoggedSet, Ref, RoutineV2, TrainingSession } from './types';

const isV2 = (x: unknown): boolean => (x as { v?: number })?.v === 2;

export const liftSet = (s: SetLog): LoggedSet => ({ ...s, phase: 'work', done: true });

export function liftBlock(e: { ref: string; sets: SetLog[] }): Block {
  const b: Block = { ref: e.ref as Ref, mode: modeOf(e.ref), sets: e.sets.map(liftSet) };
  if (!exByRef(e.ref)) b.unknown = true;
  return b;
}

export function liftWorkout(w: Workout | TrainingSession): TrainingSession {
  if (isV2(w)) return w as TrainingSession;
  if (!w || typeof w !== 'object' || Array.isArray(w)) throw new Error('Invalid v1 workout: record must be an object');
  const r = w as Workout, d = r.data;
  if (typeof r.id !== 'string' || !r.id || typeof r.subject !== 'string' || !r.subject ||
      typeof r.createdAt !== 'string' || !Number.isFinite(Date.parse(r.createdAt)) ||
      !r.source || typeof r.source !== 'object' || Array.isArray(r.source) || typeof r.gosDataset !== 'string') {
    throw new Error(`Invalid v1 workout ${String(r.id ?? '')}: malformed record metadata`);
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    throw new Error(`Invalid v1 workout ${String(r?.id ?? '')}: data must be an object`);
  }
  if (typeof d.startedAt !== 'string' || !Number.isFinite(Date.parse(d.startedAt)) ||
      typeof d.endedAt !== 'string' || !Number.isFinite(Date.parse(d.endedAt))) {
    throw new Error(`Invalid v1 workout ${String(r.id ?? '')}: start/end time is missing or invalid`);
  }
  if (Date.parse(d.endedAt) < Date.parse(d.startedAt)) {
    throw new Error(`Invalid v1 workout ${String(r.id ?? '')}: end time precedes start time`);
  }
  if (!Array.isArray(d.exercises)) {
    throw new Error(`Invalid v1 workout ${String(r.id ?? '')}: exercises must be an array`);
  }
  for (const exercise of d.exercises) {
    if (!exercise || typeof exercise !== 'object' || typeof exercise.ref !== 'string' || !Array.isArray(exercise.sets)) {
      throw new Error(`Invalid v1 workout ${String(r.id ?? '')}: malformed exercise block`);
    }
    if (exercise.sets.some((set) => !set || typeof set !== 'object' || Array.isArray(set))) {
      throw new Error(`Invalid v1 workout ${String(r.id ?? '')}: malformed set log`);
    }
  }
  const s: TrainingSession = { v: 2, id: r.id, subject: r.subject, startedAt: d.startedAt, endedAt: d.endedAt,
    blocks: d.exercises.map(liftBlock), createdAt: r.createdAt, updatedAt: r.createdAt,
    origin: { source: { ...r.source }, gosDataset: r.gosDataset } };
  if (d.routineId !== undefined) s.routineId = d.routineId;
  if (d.perceivedEffort !== undefined) s.perceivedEffort = d.perceivedEffort;
  if (d.notes !== undefined) s.notes = d.notes;
  if (d.energy) s.energy = { ...d.energy };
  return s;
}

export function liftRoutine(r: Routine | RoutineV2, now = new Date().toISOString()): RoutineV2 {
  if (isV2(r)) return r as RoutineV2;
  const v1 = r as Routine;
  return { v: 2, id: v1.id, name: v1.name, items: v1.exercises.map((t) => ({ ...t })), updatedAt: now };
}

export function liftActive(a: ActiveSession | ActiveSessionV2, now = new Date().toISOString()): ActiveSessionV2 {
  if (isV2(a)) return a as ActiveSessionV2;
  const v1 = a as ActiveSession;
  return { v: 2, id: v1.id, routine: liftRoutine(v1.routine, now), startedAt: v1.startedAt, index: v1.index,
    blocks: v1.exercises.map(liftBlock), restUntil: v1.restUntil, bodyKg: v1.bodyKg };
}

/** prefs.bodyKg seeds one weight metric dated at migration. */
export function liftPrefsBody(p: Pick<Preferences, 'bodyKg'>, now = new Date().toISOString()): BodyMetric[] {
  return Number.isFinite(p.bodyKg) && p.bodyKg > 0 ? [{ id: `weight-${now}`, at: now, kind: 'weight', value: p.bodyKg }] : [];
}
