/**
 * The weekly plan must stay a small, predictable rotation of the user's own routines.
 * These tests pin the boundaries that keep it honest: no medical fields, no invented
 * equipment, Monday-based dates and adherence that never counts future days as missed.
 */
import { describe, expect, it } from 'vitest';
import {
  buildProgram, GOALS, LEVELS, planAdherence, planDayDate, PROFILE_EQUIPMENT, routineScore,
  setPlanDay, validateTrainingProfile, type TrainingProfile
} from './training-plan';
import type { Program, RoutineV2 } from '../model/types';

const profile: TrainingProfile = {
  v: 1, goal: 'strength', level: 'beginner', daysPerWeek: 3, sessionMin: 40,
  equipment: ['Pull-up Bar', 'Wall'], updatedAt: '2026-11-03T12:00:00.000Z'
};
const item = (ref: string, sets = 3, reps = 6) => ({ ref, sets, reps, weightKg: 0, durationS: 10, distanceM: 0, restS: 90 });
const routine = (id: string, name: string, refs: string[]): RoutineV2 => ({
  v: 2, id, name, updatedAt: '2026-11-03T00:00:00Z', items: refs.map((ref) => item(ref))
});
const pull = routine('r-pull', 'Dominadas', ['wg:scapular-pull-up', 'wg:dead-hang']);
const floor = routine('r-floor', 'Suelo', ['wg:push-up', 'wg:plank' ]);
const skills = routine('r-skills', 'Habilidades', ['wg:l-sit-hold', 'wg:dead-hang']);

describe('validateTrainingProfile', () => {
  it('accepts a minimal profile and dedupes equipment', () => {
    expect(validateTrainingProfile({ ...profile, equipment: ['Wall', 'Wall', 'Bodyweight'] })).toEqual({
      ...profile, equipment: ['Wall', 'Bodyweight']
    });
  });

  it('rejects medical fields, unknown goals and out-of-range days', () => {
    expect(() => validateTrainingProfile({ ...profile, injuries: [] })).toThrow('inválido');
    expect(() => validateTrainingProfile({ ...profile, goal: 'rehab' })).toThrow('Objetivo inválido');
    expect(() => validateTrainingProfile({ ...profile, daysPerWeek: 7 })).toThrow('Días por semana');
    expect(() => validateTrainingProfile({ ...profile, sessionMin: 5 })).toThrow('Duración por sesión');
    expect(() => validateTrainingProfile({ ...profile, equipment: ['Barbell', 'Pool table'] })).toThrow('Equipo inválido');
    expect(() => validateTrainingProfile({ ...profile, daysPerWeek: '3' })).toThrow('Días por semana');
  });

  it('documents the only vocabulary the UI may offer', () => {
    expect(GOALS.map((g) => g.id)).toEqual(['strength', 'skills', 'consistency']);
    expect(LEVELS.map((l) => l.id)).toEqual(['beginner', 'intermediate', 'advanced']);
    expect(PROFILE_EQUIPMENT).toContain('Bodyweight');
  });
});

describe('routineScore', () => {
  it('penalises routines that need equipment the profile does not have', () => {
    const noBar = { goal: 'strength' as const, equipment: ['Wall'] };
    expect(routineScore(pull, noBar)).toBeLessThan(routineScore(floor, noBar));
  });

  it('prefers holds and skill refs when the goal is skills', () => {
    expect(routineScore(skills, { goal: 'skills', equipment: ['Pull-up Bar'] })).toBeGreaterThan(routineScore(floor, { goal: 'skills', equipment: ['Pull-up Bar'] }));
  });
});

describe('buildProgram', () => {
  it('rotates the routines over the requested weeks and days', () => {
    const program = buildProgram(profile, [pull, floor], { startDate: '2026-11-04', weeks: 4 });
    expect(program).toMatchObject({ id: 'program-2026-11-04', startDate: '2026-11-04', weeks: 4, daysPerWeek: 3, goal: 'strength', source: 'assessment' });
    expect(program.days).toHaveLength(12);
    expect(program.days[0]).toMatchObject({ week: 1, day: 1 });
    expect(program.days[11]).toMatchObject({ week: 4, day: 3 });
    expect(new Set(program.days.map((d) => d.routineId))).toEqual(new Set(['r-pull', 'r-floor']));
    expect(program.deload).toEqual({ everyNWeeks: 4, factor: 0.7, reactive: true });
  });

  it('refuses to invent a plan without routines and bounds the horizon', () => {
    expect(() => buildProgram(profile, [], { startDate: '2026-11-04' })).toThrow('al menos una rutina');
    expect(() => buildProgram(profile, [pull], { startDate: '2026-11-04', weeks: 0 })).toThrow('1–26 semanas');
    expect(() => buildProgram(profile, [pull], { startDate: '04/11/2026' })).toThrow('Fecha de inicio');
  });

  it('starts weeks on Monday regardless of the start date weekday', () => {
    const program = buildProgram(profile, [pull], { startDate: '2026-11-04' });
    expect(planDayDate(program.startDate, 1, 1)).toBe('2026-11-02');
    expect(planDayDate(program.startDate, 2, 1)).toBe('2026-11-09');
    expect(planDayDate(program.startDate, 1, 7)).toBe('2026-11-08');
  });
});

describe('planAdherence', () => {
  const program: Program = buildProgram(profile, [pull, floor], { startDate: '2026-11-02', weeks: 2 });

  it('counts only planned days up to today and matches routine plus local date', () => {
    const adherence = planAdherence(program, [
      { startedAt: '2026-11-02T15:00:00.000Z', routineId: 'r-pull' },
      { startedAt: '2026-11-03T15:00:00.000Z', routineId: 'r-floor' },
      { startedAt: '2026-11-04T15:00:00.000Z', routineId: 'r-pull' },
      { startedAt: '2026-11-05T15:00:00.000Z', routineId: 'r-pull' }
    ], { today: '2026-11-05', timeZone: 'America/Bogota' });
    expect(adherence.planned).toBe(3);
    expect(adherence.completed).toBe(3);
    expect(adherence.pct).toBe(100);
    expect(adherence.next?.date).toBe('2026-11-09');
    expect(adherence.byWeek).toEqual([{ week: 1, planned: 3, completed: 3 }, { week: 2, planned: 0, completed: 0 }]);
  });

  it('does not count a session of another routine and never marks future days missed', () => {
    const adherence = planAdherence(program, [
      { startedAt: '2026-11-02T15:00:00.000Z', routineId: 'r-skills' },
      { startedAt: '2026-11-30T15:00:00.000Z', routineId: 'r-pull' }
    ], { today: '2026-11-02', timeZone: 'America/Bogota' });
    expect(adherence.planned).toBe(1);
    expect(adherence.completed).toBe(0);
    expect(adherence.pct).toBe(0);
    expect(adherence.next).toMatchObject({ week: 1, day: 1, routineId: 'r-pull', done: false });
  });

  it('grouping follows the user time zone, not UTC', () => {
    // 2026-11-03T02:00Z is still 2026-11-02 in Bogotá (UTC-5).
    const adherence = planAdherence(program, [{ startedAt: '2026-11-03T02:00:00.000Z', routineId: 'r-pull' }],
      { today: '2026-11-02', timeZone: 'America/Bogota' });
    expect(adherence.days.find((d) => d.date === '2026-11-02')?.done).toBe(true);
    expect(planAdherence(program, [{ startedAt: '2026-11-03T02:00:00.000Z', routineId: 'r-pull' }],
      { today: '2026-11-02', timeZone: 'UTC' }).days.find((d) => d.date === '2026-11-02')?.done).toBe(false);
  });
});

describe('setPlanDay', () => {
  it('replaces one day, marks the plan as user-owned and leaves the original untouched', () => {
    const program = buildProgram(profile, [pull, floor], { startDate: '2026-11-02', weeks: 1 });
    const before = program.days[0].routineId;
    const next = setPlanDay(program, 1, 1, 'r-skills');
    expect(next.days[0].routineId).toBe('r-skills');
    expect(next.source).toBe('user');
    expect(program.days[0].routineId).toBe(before);
    expect(() => setPlanDay(program, 9, 1, 'r-skills')).toThrow('Día no encontrado');
  });
});
