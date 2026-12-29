import { describe, expect, it } from 'vitest';
import { exByRef, registerCustom } from '../model/catalogue';
import { completeWorkout, recordSet, startWorkout, validateRoutine } from '../session';

describe('FEAT-041: custom:<slug> exercises end-to-end in session.ts', () => {
  it('validates routine, starts workout, records sets and completes session with custom:<slug>', () => {
    registerCustom([
      {
        id: 'custom:wall-chin-tuck',
        slug: 'wall-chin-tuck',
        name: 'Wall Chin Tuck',
        name_es: 'Retracción cervical en pared',
        muscleGroup: 'neck',
        equipment: 'Wall',
        exerciseType: 'duration',
      } as any,
    ]);

    expect(exByRef('custom:wall-chin-tuck')).toBeDefined();

    const routine: any = {
      v: 2,
      id: 'rt-custom-posture',
      name: 'Postura cervical',
      kind: 'mobility',
      updatedAt: '2026-12-18T18:00:00Z',
      items: [
        {
          ref: 'custom:wall-chin-tuck',
          mode: 'time',
          sets: 2,
          reps: 0,
          weightKg: 0,
          durationS: 20,
          distanceM: 0,
          restS: 45,
          prog: 'time',
          goal: 'mobility',
        },
      ],
    };

    expect(() => validateRoutine(routine)).not.toThrow();

    const active = startWorkout(routine, 80);
    expect(active.v).toBe(2);

    const updated = recordSet(active, { durationS: 20 } as any);
    const endedAt = new Date(Date.parse(active.startedAt) + 600_000).toISOString();
    const finished = completeWorkout(updated, 'test-user', endedAt);
    expect(finished.v).toBe(2);
  });
});
