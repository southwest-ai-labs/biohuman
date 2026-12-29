/** Off-catalogue skill marks are small, bounded, local-only numbers; these tests pin that. */
import { describe, expect, it } from 'vitest';
import { addSkillMeasure, OFF_CATALOGUE_SKILLS, skillTrend, validateSkillMeasure, type SkillMeasure } from './skill-measures';

const mark = (over: Partial<SkillMeasure> = {}): SkillMeasure => ({
  id: 'm1', skill: 'handstand-free', metric: 'durationS', value: 12.34, at: '2026-11-03T12:00:00.000Z', ...over
});

describe('validateSkillMeasure', () => {
  it('rounds to a tenth of a second and keeps only the declared fields', () => {
    expect(validateSkillMeasure(mark())).toEqual({ ...mark(), value: 12.3 });
  });

  it('rejects unknown skills, metrics, extra fields and out-of-range times', () => {
    expect(() => validateSkillMeasure(mark({ skill: 'handstand-free' as never, metric: 'durationS' }))).not.toThrow();
    expect(() => validateSkillMeasure({ ...mark(), skill: 'backflip' })).toThrow('Habilidad');
    expect(() => validateSkillMeasure({ ...mark(), metric: 'reps' })).toThrow('Métrica');
    expect(() => validateSkillMeasure({ ...mark(), note: 'dolor de hombro' })).toThrow('inválida');
    expect(() => validateSkillMeasure(mark({ value: 0 }))).toThrow('0,1–3600');
    expect(() => validateSkillMeasure(mark({ value: 4000 }))).toThrow('0,1–3600');
    expect(() => validateSkillMeasure(mark({ at: '03/11/2026' }))).toThrow('Fecha');
  });

  it('ships at least the freestanding handstand as a declared skill', () => {
    expect(OFF_CATALOGUE_SKILLS.map((s) => s.id)).toContain('handstand-free');
  });
});

describe('addSkillMeasure', () => {
  it('sorts newest first, replaces the same id and caps the series', () => {
    const older = mark({ id: 'a', at: '2026-11-01T12:00:00.000Z', value: 8 });
    const newer = mark({ id: 'b', at: '2026-11-03T12:00:00.000Z', value: 10 });
    expect(addSkillMeasure([older], newer).map((m) => m.id)).toEqual(['b', 'a']);
    expect(addSkillMeasure([older], mark({ id: 'a', value: 9 }))).toHaveLength(1);
    const many = Array.from({ length: 5 }, (_, i) => mark({ id: `m${i}`, at: `2026-11-0${i + 1}T12:00:00.000Z` }));
    expect(addSkillMeasure(many, mark({ id: 'z' }), 3)).toHaveLength(3);
  });
});

describe('skillTrend', () => {
  it('reports best, latest, average and change against the previous attempt', () => {
    const rows = [
      mark({ id: 'a', at: '2026-11-01T12:00:00.000Z', value: 10 }),
      mark({ id: 'b', at: '2026-11-02T12:00:00.000Z', value: 14 }),
      mark({ id: 'c', at: '2026-11-03T12:00:00.000Z', value: 18 })
    ];
    expect(skillTrend(rows, 'handstand-free')).toEqual({
      skill: 'handstand-free', count: 3, bestS: 18, lastS: 18,
      bestAt: '2026-11-03T12:00:00.000Z', lastAt: '2026-11-03T12:00:00.000Z', averageS: 14, deltaS: 4
    });
  });

  it('handles the empty and single-attempt cases without inventing a delta', () => {
    expect(skillTrend([], 'handstand-free')).toMatchObject({ count: 0, lastS: null, deltaS: null });
    expect(skillTrend([mark({ value: 9 })], 'handstand-free')).toMatchObject({ count: 1, bestS: 9, deltaS: null });
  });
});
